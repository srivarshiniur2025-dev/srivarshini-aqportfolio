"use client";

import { useMemo } from "react";
import * as THREE from "three";
import { patchMaterial } from "@/lib/materials";
import { rng } from "@/lib/random";
import { terrainHeight } from "@/lib/terrain";
import { live } from "@/lib/atmosphere";
import { runtime, useApp } from "@/state/store";
import { localRay, useRoom, useRoomFrame } from "../Room";
import { fishGeometry } from "./build";

/** Colour variants (spec: 4 colour variants in one atlas, extended with two reef species). */
export const FISH_VARIANTS = {
  yellowTang: 0,
  blueTang: 1,
  clown: 2,
  idol: 3,
  chromis: 4,
  anthias: 5,
} as const;

const FISH_FRAGMENT = /* glsl */ `
  vec3 L = vCLocal; float v = vVariant + 0.5;
  vec3 col = vec3(1.0);
  float top = smoothstep(-0.05, 0.25, L.y);
  if (v < 1.0) { // yellow tang
    col = vec3(1.0, 0.78, 0.06) * (0.9 + 0.1 * top);
    col = mix(col, vec3(1.0), smoothstep(0.3, 0.36, L.z) * smoothstep(0.03, 0.0, abs(L.y)) * 0.8);
  } else if (v < 2.0) { // regal blue tang
    col = vec3(0.07, 0.25, 0.95);
    float palette = smoothstep(0.05, 0.0, abs(L.y - 0.07 - 0.12 * sin((L.z + 0.2) * 5.0)) - 0.03) * step(-0.3, L.z) * step(L.z, 0.3);
    col = mix(col, vec3(0.02, 0.03, 0.08), palette);
    col = mix(col, vec3(1.0, 0.85, 0.1), step(0.42, L.z));
  } else if (v < 3.0) { // clownfish
    col = vec3(1.0, 0.36, 0.04);
    float band = 0.0;
    band += smoothstep(0.035, 0.02, abs(L.z + 0.24));
    band += smoothstep(0.03, 0.015, abs(L.z - 0.04));
    band += smoothstep(0.025, 0.01, abs(L.z - 0.33));
    float edge = 0.0;
    edge += smoothstep(0.05, 0.035, abs(L.z + 0.24)) - smoothstep(0.035, 0.02, abs(L.z + 0.24));
    edge += smoothstep(0.045, 0.03, abs(L.z - 0.04)) - smoothstep(0.03, 0.015, abs(L.z - 0.04));
    col = mix(col, vec3(1.0), clamp(band, 0.0, 1.0));
    col = mix(col, vec3(0.03), clamp(edge, 0.0, 1.0) * 0.9);
  } else if (v < 4.0) { // moorish idol
    col = mix(vec3(0.98, 0.96, 0.88), vec3(1.0, 0.85, 0.2), smoothstep(0.0, 0.3, L.z));
    float b1 = smoothstep(0.06, 0.04, abs(L.z + 0.15));
    float b2 = smoothstep(0.07, 0.05, abs(L.z - 0.2));
    col = mix(col, vec3(0.02), clamp(b1 + b2, 0.0, 1.0));
  } else if (v < 5.0) { // chromis
    col = mix(vec3(0.15, 0.75, 0.85), vec3(0.4, 0.95, 0.75), top);
  } else { // anthias
    col = mix(vec3(1.0, 0.35, 0.55), vec3(1.0, 0.6, 0.3), smoothstep(-0.1, 0.2, L.y));
  }
  if (vPart > 1.5 && vPart < 2.5) col = vec3(0.02);
  if (vPart > 0.5 && vPart < 1.5) col *= 0.85;
  diffuseColor.rgb *= col;
`;

export function fishMaterial(key = "fish") {
  return patchMaterial(new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.38, metalness: 0.15, side: THREE.DoubleSide }), {
    key,
    caustics: 0.9,
    varyings: "varying float vPart; varying float vVariant; varying float vGlowFish;",
    vertexHead: "attribute float aPart; attribute float aT; attribute float aPhase; attribute float aSpeed; attribute float aVariant;",
    vertexBegin: /* glsl */ `
      vPart = aPart; vVariant = aVariant; vGlowFish = 0.0;
      float tail = smoothstep(0.1, 1.0, aT);
      float w = sin(uTime * 6.2831 * 2.2 * aSpeed + aPhase * 6.2831 - position.z * 5.0);
      transformed.x += w * 0.08 * tail * (0.35 + tail);
      if (aPart > 2.5 && aPart < 3.5) transformed.y += sin(uTime * 6.2831 * 1.6 * aSpeed + aPhase * 19.0) * 0.025;
      if (aPart > 0.5 && aPart < 1.5) transformed.x += sin(uTime * 5.0 + aPhase * 7.0 + position.z * 6.0) * 0.012;
    `,
    fragmentColor: FISH_FRAGMENT,
    fragmentEmissive: /* glsl */ `
      vec3 Vv = normalize(cameraPosition - vCWorld);
      float fr = pow(1.0 - abs(dot(normalize(vCNormal), Vv)), 2.0);
      // iridescent sheen picking up the light from above
      vec3 irid = 0.5 + 0.5 * cos(6.2831 * (fr * 0.8 + vec3(0.0, 0.33, 0.67)));
      totalEmissiveRadiance += irid * fr * 0.12 * diffuseColor.rgb;
      // bioluminescent mode: stripes glow cyan
      float stripe = step(0.5, fract(vCLocal.z * 9.0)) * step(0.6, vPart < 0.5 ? 1.0 : 0.0);
      totalEmissiveRadiance += vec3(0.36, 0.79, 0.92) * 0.6 * uBio * stripe * 1.4;
    `,
  });
}

export interface SchoolDef {
  variant: number;
  size: number;
  count: number;
}

interface Props {
  schools: SchoolDef[];
  min: [number, number, number];
  max: [number, number, number];
  seed?: number;
  /** extra local-space obstacles (sphere centre, radius) */
  obstacles?: { c: THREE.Vector3; r: number }[];
}

/** Boid schools (spec marineLifeSystem.boids) — instanced, one draw call. */
export default function FishSchool({ schools, min, max, seed = 1, obstacles = [] }: Props) {
  const room = useRoom();
  const mode = useApp((s) => s.mode);
  const isMobile = useApp((s) => s.isMobile);
  const quality = useApp((s) => s.quality);
  const scaleCount = isMobile ? 70 / 220 : quality === "medium" ? 130 / 220 : 1;

  const sim = useMemo(() => {
    const r = rng(seed * 7919);
    const defs = schools.map((s) => ({ ...s, count: Math.max(6, Math.round(s.count * scaleCount)) }));
    const n = defs.reduce((a, s) => a + s.count, 0);
    const geo = fishGeometry("tang");
    const slim = fishGeometry("slim");
    const mat = fishMaterial();
    const phase = new Float32Array(n);
    const speedAttr = new Float32Array(n).fill(1);
    const variant = new Float32Array(n);
    const pos = new Float32Array(n * 3);
    const vel = new Float32Array(n * 3);
    const school = new Uint8Array(n);
    const size = new Float32Array(n);
    const quat: THREE.Quaternion[] = [];
    let k = 0;
    const lo = new THREE.Vector3(...min);
    const hi = new THREE.Vector3(...max);
    const centres = defs.map(() => new THREE.Vector3(r.range(lo.x + 6, hi.x - 6), r.range(lo.y + 3, hi.y - 3), r.range(lo.z + 5, hi.z - 3)));
    defs.forEach((s, si) => {
      for (let i = 0; i < s.count; i++) {
        pos[k * 3] = centres[si].x + r.range(-3, 3);
        pos[k * 3 + 1] = centres[si].y + r.range(-1.5, 1.5);
        pos[k * 3 + 2] = centres[si].z + r.range(-3, 3);
        vel[k * 3] = r.range(-1, 1);
        vel[k * 3 + 2] = r.range(-1, 1);
        phase[k] = r.next();
        variant[k] = s.variant;
        school[k] = si;
        size[k] = s.size * r.range(0.6, 1.3);
        quat.push(new THREE.Quaternion());
        k++;
      }
    });
    const pick = (g: THREE.BufferGeometry) => {
      const gg = g.clone();
      gg.setAttribute("aPhase", new THREE.InstancedBufferAttribute(phase, 1));
      gg.setAttribute("aSpeed", new THREE.InstancedBufferAttribute(speedAttr, 1).setUsage(THREE.DynamicDrawUsage));
      gg.setAttribute("aVariant", new THREE.InstancedBufferAttribute(variant, 1));
      return gg;
    };
    const useSlim = defs.some((d) => d.variant === FISH_VARIANTS.chromis || d.variant === FISH_VARIANTS.anthias);
    const mesh = new THREE.InstancedMesh(pick(useSlim ? slim : geo), mat, n);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    // terrain lookup in local space
    const gx = Math.ceil(hi.x - lo.x) + 2;
    const gz = Math.ceil(hi.z - lo.z) + 2;
    const heights = new Float32Array(gx * gz);
    for (let i = 0; i < gx; i++)
      for (let j = 0; j < gz; j++) heights[i * gz + j] = terrainHeight(lo.x + i + room.origin.x, lo.z + j + room.origin.z) - room.origin.y;
    const ground = (x: number, z: number) => {
      const i = Math.max(0, Math.min(gx - 1, Math.round(x - lo.x)));
      const j = Math.max(0, Math.min(gz - 1, Math.round(z - lo.z)));
      return heights[i * gz + j];
    };
    const targets = centres.map((c) => c.clone());
    const wander = defs.map(() => ({ a: r.range(0, 6.28), b: r.range(0, 6.28), sp: r.range(0.03, 0.07) }));
    return {
      n,
      mesh,
      pos,
      vel,
      school,
      size,
      quat,
      lo,
      hi,
      ground,
      targets,
      wander,
      speedAttr: mesh.geometry.getAttribute("aSpeed") as THREE.InstancedBufferAttribute,
      formation: { school: -1, until: 0, next: r.range(20, 40), centre: new THREE.Vector3() },
      flee: new Float32Array(n),
      r,
    };
  }, [schools, min, max, seed, scaleCount, room.origin]);

  const tmp = useMemo(
    () => ({
      m: new THREE.Matrix4(),
      q: new THREE.Quaternion(),
      s: new THREE.Vector3(),
      p: new THREE.Vector3(),
      v: new THREE.Vector3(),
      eye: new THREE.Vector3(),
      target: new THREE.Vector3(),
      up: new THREE.Vector3(0, 1, 0),
      ray: new THREE.Ray(),
      pred: [] as THREE.Vector3[],
      cells: new Map<number, number[]>(),
    }),
    [],
  );

  useRoomFrame((_, dt) => {
    const S = sim;
    const t = runtime.time;
    const spd = runtime.speed;
    if (spd < 0.001) return;
    const step = dt * spd;
    const { pos, vel } = S;
    const abyssHide = mode === "mode.abyss" ? 0.3 : 1;
    const calm = mode === "mode.calm";

    // school wander targets drift on slow Lissajous loops
    S.targets.forEach((tg, i) => {
      const w = S.wander[i];
      tg.set(
        THREE.MathUtils.lerp(S.lo.x + 5, S.hi.x - 5, 0.5 + 0.5 * Math.sin(t * w.sp + w.a)),
        THREE.MathUtils.lerp(S.lo.y + 2.5, S.hi.y - 3, 0.5 + 0.5 * Math.sin(t * w.sp * 1.3 + w.b)),
        THREE.MathUtils.lerp(S.lo.z + 4, S.hi.z - 2, 0.5 + 0.5 * Math.cos(t * w.sp * 0.8 + w.a * 2.0)),
      );
    });

    // occasional vortex formation (anim.fish.formation)
    const F = S.formation;
    if (!calm && t > F.next && F.school < 0) {
      F.school = Math.floor(S.r.next() * S.targets.length);
      F.until = t + 9;
      F.centre.copy(S.targets[F.school]);
    }
    if (F.school >= 0 && t > F.until) {
      F.school = -1;
      F.next = t + S.r.range(45, 90);
    }

    // spatial hash
    const cell = 3;
    tmp.cells.clear();
    const key = (x: number, y: number, z: number) => ((Math.floor(x / cell) + 512) * 1024 + (Math.floor(y / cell) + 512)) * 1024 + (Math.floor(z / cell) + 512);
    for (let i = 0; i < S.n; i++) {
      const k = key(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
      let arr = tmp.cells.get(k);
      if (!arr) tmp.cells.set(k, (arr = []));
      arr.push(i);
    }

    localRay(room, tmp.ray);
    const pointerOn = runtime.pointerActive;
    tmp.pred.length = 0;
    for (const p of runtime.predators) tmp.pred.push(tmp.p.copy(p).sub(room.origin).clone());

    for (let i = 0; i < S.n; i++) {
      const px = pos[i * 3];
      const py = pos[i * 3 + 1];
      const pz = pos[i * 3 + 2];
      let vx = vel[i * 3];
      let vy = vel[i * 3 + 1];
      let vz = vel[i * 3 + 2];
      let sx = 0,
        sy = 0,
        sz = 0,
        ax = 0,
        ay = 0,
        az = 0,
        cx = 0,
        cy = 0,
        cz = 0,
        nc = 0;
      const si = S.school[i];
      const cxk = Math.floor(px / cell);
      const cyk = Math.floor(py / cell);
      const czk = Math.floor(pz / cell);
      let neighbours = 0;
      outer: for (let a = -1; a <= 1; a++)
        for (let b = -1; b <= 1; b++)
          for (let c = -1; c <= 1; c++) {
            const arr = tmp.cells.get(((cxk + a + 512) * 1024 + (cyk + b + 512)) * 1024 + (czk + c + 512));
            if (!arr) continue;
            for (const j of arr) {
              if (j === i) continue;
              const dx = pos[j * 3] - px;
              const dy = pos[j * 3 + 1] - py;
              const dz = pos[j * 3 + 2] - pz;
              const d2 = dx * dx + dy * dy + dz * dz;
              if (d2 < 0.45 * 0.45 * (S.size[i] * 5)) {
                const inv = 1 / Math.max(d2, 0.01);
                sx -= dx * inv;
                sy -= dy * inv;
                sz -= dz * inv;
              }
              if (S.school[j] === si && d2 < 2.6 * 2.6) {
                ax += vel[j * 3];
                ay += vel[j * 3 + 1];
                az += vel[j * 3 + 2];
                cx += dx;
                cy += dy;
                cz += dz;
                nc++;
              }
              if (++neighbours >= 7) break outer;
            }
          }
      let fx = sx * 1.6 * 0.05,
        fy = sy * 1.6 * 0.05,
        fz = sz * 1.6 * 0.05;
      if (nc > 0) {
        fx += (ax / nc - vx) * 1.0 * 0.6 + (cx / nc) * 0.8 * 0.35;
        fy += (ay / nc - vy) * 1.0 * 0.6 + (cy / nc) * 0.8 * 0.35;
        fz += (az / nc - vz) * 1.0 * 0.6 + (cz / nc) * 0.8 * 0.35;
      }
      // school goal
      const tg = S.targets[si];
      fx += (tg.x - px) * 0.05;
      fy += (tg.y - py) * 0.05;
      fz += (tg.z - pz) * 0.05;
      // formation vortex
      if (F.school === si) {
        const rx = px - F.centre.x;
        const rz = pz - F.centre.z;
        const d = Math.hypot(rx, rz) + 1e-3;
        fx += (-rz / d) * 2.2 + (rx / d) * (4 - d) * 0.6;
        fz += (rx / d) * 2.2 + (rz / d) * (4 - d) * 0.6;
        fy += (F.centre.y + Math.sin(t + rx) * 0.8 - py) * 0.3;
      }
      // boundaries
      const m = 1.5;
      if (px < S.lo.x + m) fx += (S.lo.x + m - px) * 2;
      if (px > S.hi.x - m) fx -= (px - S.hi.x + m) * 2;
      if (pz < S.lo.z + m) fz += (S.lo.z + m - pz) * 2;
      if (pz > S.hi.z - m) fz -= (pz - S.hi.z + m) * 4;
      if (py > S.hi.y - m) fy -= (py - S.hi.y + m) * 2;
      const gnd = S.ground(px, pz) + 0.7;
      if (py < gnd + 1) fy += (gnd + 1 - py) * 3;
      for (const o of obstacles) {
        const dx = px - o.c.x;
        const dy = py - o.c.y;
        const dz = pz - o.c.z;
        const d = Math.hypot(dx, dy, dz);
        if (d < o.r + 1.5) {
          const k = ((o.r + 1.5 - d) / d) * 2.5;
          fx += dx * k;
          fy += dy * k;
          fz += dz * k;
        }
      }
      // predators (shark, whale)
      let threat = 0;
      for (const pr of tmp.pred) {
        const dx = px - pr.x;
        const dy = py - pr.y;
        const dz = pz - pr.z;
        const d = Math.hypot(dx, dy, dz);
        if (d < 8) {
          const k = ((8 - d) / (d + 0.1)) * 3;
          fx += dx * k;
          fy += dy * k * 0.5;
          fz += dz * k;
          threat = 1;
        }
      }
      // the visitor's pointer ray
      if (pointerOn) {
        tmp.p.set(px, py, pz);
        const d2 = tmp.ray.distanceSqToPoint(tmp.p);
        if (d2 < 2.5 * 2.5) {
          tmp.ray.closestPointToPoint(tmp.p, tmp.v);
          const d = Math.sqrt(d2) + 0.05;
          const k = ((2.5 - d) / d) * 3.2;
          fx += (px - tmp.v.x) * k;
          fy += (py - tmp.v.y) * k;
          fz += (pz - tmp.v.z) * k;
          threat = 1;
        }
      }
      S.flee[i] = threat ? 1.5 : Math.max(0, S.flee[i] - step);
      const fleeing = S.flee[i] > 0;
      vx += fx * step;
      vy += fy * step * 0.7;
      vz += fz * step;
      const sp = Math.hypot(vx, vy, vz);
      const maxS = (fleeing ? 3.0 : 2.2) * (calm ? 0.6 : 1);
      const minS = 0.5;
      const cl = Math.min(maxS, Math.max(minS, sp));
      vx = (vx / (sp || 1)) * cl;
      vy = (vy / (sp || 1)) * cl * 0.6;
      vz = (vz / (sp || 1)) * cl;
      vel[i * 3] = vx;
      vel[i * 3 + 1] = vy;
      vel[i * 3 + 2] = vz;
      pos[i * 3] = Math.min(S.hi.x, Math.max(S.lo.x, px + vx * step));
      pos[i * 3 + 1] = Math.min(S.hi.y, Math.max(Math.max(S.lo.y, gnd), py + vy * step));
      pos[i * 3 + 2] = Math.min(S.hi.z, Math.max(S.lo.z, pz + vz * step));
      (S.speedAttr.array as Float32Array)[i] = 0.7 + cl * 0.35 + (fleeing ? 0.8 : 0);

      // orientation: local -Z along velocity, smoothed
      tmp.eye.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
      tmp.target.set(tmp.eye.x + vx, tmp.eye.y + vy, tmp.eye.z + vz);
      tmp.m.lookAt(tmp.eye, tmp.target, tmp.up);
      tmp.q.setFromRotationMatrix(tmp.m);
      S.quat[i].slerp(tmp.q, Math.min(1, dt * 6));
      const hide = abyssHide < 1 && i % 10 >= 3 ? 0 : 1;
      tmp.s.setScalar(S.size[i] * hide);
      tmp.m.compose(tmp.eye, S.quat[i], tmp.s);
      S.mesh.setMatrixAt(i, tmp.m);
    }
    S.mesh.instanceMatrix.needsUpdate = true;
    S.speedAttr.needsUpdate = true;
    void live;
  });

  return <primitive object={sim.mesh} />;
}
