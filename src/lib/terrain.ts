import * as THREE from "three";
import { scenes, shots } from "@/spec";
import { tunnels } from "./rail";

/** Fast 2D value noise for build-time geometry. */
function hash(x: number, y: number) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
export function noise2(x: number, y: number) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi);
  const b = hash(xi + 1, yi);
  const c = hash(xi, yi + 1);
  const d = hash(xi + 1, yi + 1);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
}
export function fbm2(x: number, y: number, oct = 4) {
  let s = 0;
  let a = 0.5;
  for (let i = 0; i < oct; i++) {
    s += a * noise2(x, y);
    x *= 2.03;
    y *= 2.03;
    a *= 0.5;
  }
  return s;
}

const Z_MAX = 90;
const Z_MIN = -780;
const STEP = 1;
const N = Math.floor((Z_MAX - Z_MIN) / STEP) + 1;

/** Lookup of the camera rail height by world z, then the canyon floor beneath it. */
const floorLut = (() => {
  const pathY = new Float32Array(N).fill(NaN);
  const samples: { z: number; y: number }[] = [];
  shots.forEach((s) => {
    samples.push({ z: s.positionStart[2], y: s.positionStart[1] });
    samples.push({ z: s.positionEnd[2], y: s.positionEnd[1] });
  });
  const p = new THREE.Vector3();
  tunnels.forEach((t) => {
    for (let i = 0; i <= 400; i++) {
      t.curve.getPointAt(i / 400, p);
      samples.push({ z: p.z, y: p.y });
    }
  });
  samples.sort((a, b) => b.z - a.z);
  for (let i = 0; i < N; i++) {
    const z = Z_MAX - i * STEP;
    // nearest samples above / below
    let lo = samples[0];
    let hi = samples[samples.length - 1];
    for (let k = 0; k < samples.length - 1; k++) {
      if (samples[k].z >= z && samples[k + 1].z <= z) {
        lo = samples[k];
        hi = samples[k + 1];
        break;
      }
    }
    if (z > samples[0].z) pathY[i] = samples[0].y;
    else if (z < samples[samples.length - 1].z) pathY[i] = samples[samples.length - 1].y;
    else {
      const f = lo.z === hi.z ? 0 : (lo.z - z) / (lo.z - hi.z);
      pathY[i] = lo.y + (hi.y - lo.y) * f;
    }
  }
  const floor = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const z = Z_MAX - i * STEP;
    let f = pathY[i] - 5.2;
    for (const sc of scenes) {
      const lz = z - sc.worldOrigin[2];
      if (lz < 18 && lz > -14) f = Math.min(f, sc.worldOrigin[1] - 1.6);
    }
    floor[i] = f;
  }
  // smooth, never rising above the raw clearance
  const out = new Float32Array(N);
  const R = 10;
  for (let i = 0; i < N; i++) {
    let s = 0;
    let w = 0;
    let m = Infinity;
    for (let k = -R; k <= R; k++) {
      const j = Math.min(N - 1, Math.max(0, i + k));
      const ww = 1 - Math.abs(k) / (R + 1);
      s += floor[j] * ww;
      w += ww;
      m = Math.min(m, floor[j]);
    }
    out[i] = Math.min(s / w, floor[i], m + 1.2);
  }
  return out;
})();

export function canyonFloor(zWorld: number) {
  const f = (Z_MAX - zWorld) / STEP;
  const i = Math.max(0, Math.min(N - 2, Math.floor(f)));
  const t = Math.min(1, Math.max(0, f - i));
  return floorLut[i] + (floorLut[i + 1] - floorLut[i]) * t;
}

/** Terrain height at a world position: canyon floor + dunes, rising rock walls to the sides. */
export function terrainHeight(x: number, z: number) {
  const base = canyonFloor(z);
  const ax = Math.abs(x);
  const centre = THREE.MathUtils.smoothstep(ax, 7, 22);
  const dunes = (fbm2(x * 0.045, z * 0.045) * 1.3 + Math.sin(x * 0.35 + z * 0.08) * 0.18) * (0.35 + centre);
  const walls = THREE.MathUtils.smoothstep(ax, 24, 78) * (14 + fbm2(x * 0.03 + 7, z * 0.03) * 10) + THREE.MathUtils.smoothstep(ax, 60, 120) * 18;
  const ridges = Math.pow(Math.abs(fbm2(x * 0.02 - 3, z * 0.02 + 5, 3)), 1.5) * 9 * THREE.MathUtils.smoothstep(ax, 30, 70);
  // keep the strip beneath rooms and tunnels below the clearance line
  return base + Math.min(dunes, centre * 2.5) - (1 - centre) * 0.6 + walls + ridges;
}

export const TERRAIN_BOUNDS = { zMax: Z_MAX - 10, zMin: Z_MIN + 10, halfWidth: 140 };
