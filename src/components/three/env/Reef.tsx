"use client";

import { useMemo } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { U } from "@/lib/atmosphere";
import { patchMaterial } from "@/lib/materials";
import { rng, type Rng } from "@/lib/random";
import { terrainHeight } from "@/lib/terrain";
import { useApp } from "@/state/store";
import { useRoom } from "../Room";

/** aKind: 0 plain, 1 fan lattice, 2 brain grooves, 3 polyp tip */
function part(g: THREE.BufferGeometry, color: THREE.Color, kind: number, hMax: number) {
  const ng = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(ng.attributes)) if (k !== "position" && k !== "normal") ng.deleteAttribute(k);
  const n = ng.attributes.position.count;
  const col = new Float32Array(n * 3);
  const h = new Float32Array(n);
  const kd = new Float32Array(n).fill(kind);
  const p = ng.attributes.position;
  for (let i = 0; i < n; i++) {
    const hh = THREE.MathUtils.clamp(p.getY(i) / hMax, 0, 1);
    h[i] = hh;
    const shade = 0.55 + 0.45 * hh;
    col[i * 3] = color.r * shade;
    col[i * 3 + 1] = color.g * shade;
    col[i * 3 + 2] = color.b * shade;
  }
  ng.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  ng.setAttribute("aH", new THREE.Float32BufferAttribute(h, 1));
  ng.setAttribute("aKind", new THREE.Float32BufferAttribute(kd, 1));
  return ng;
}

const up = new THREE.Vector3(0, 1, 0);

function branching(r: Rng) {
  const parts: THREE.BufferGeometry[] = [];
  const white = new THREE.Color(1, 1, 1);
  const H = 1.5;
  const grow = (start: THREE.Vector3, dir: THREE.Vector3, len: number, rad: number, depth: number) => {
    const end = start.clone().addScaledVector(dir, len);
    const g = new THREE.CylinderGeometry(rad * 0.72, rad, len, 6, 1, true);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, dir));
    g.translate((start.x + end.x) / 2, (start.y + end.y) / 2, (start.z + end.z) / 2);
    parts.push(part(g, white, 0, H));
    if (depth >= 3 || rad < 0.03) {
      const tip = new THREE.SphereGeometry(rad * 0.9, 6, 4);
      tip.translate(end.x, end.y, end.z);
      parts.push(part(tip, white, 3, H));
      return;
    }
    const kids = r.int(2, 3);
    for (let i = 0; i < kids; i++) {
      const d = dir
        .clone()
        .add(new THREE.Vector3(r.range(-0.7, 0.7), r.range(0.1, 0.5), r.range(-0.7, 0.7)))
        .normalize();
      grow(end, d, len * r.range(0.65, 0.85), rad * 0.72, depth + 1);
    }
  };
  for (let i = 0; i < 3; i++) {
    const d = new THREE.Vector3(r.range(-0.4, 0.4), 1, r.range(-0.4, 0.4)).normalize();
    grow(new THREE.Vector3(r.range(-0.1, 0.1), 0, r.range(-0.1, 0.1)), d, 0.45, 0.085, 0);
  }
  return mergeGeometries(parts)!;
}

function table() {
  const white = new THREE.Color(1, 1, 1);
  const stalk = new THREE.CylinderGeometry(0.08, 0.14, 0.6, 8, 1, true);
  stalk.translate(0, 0.3, 0);
  const top = new THREE.CylinderGeometry(0.95, 0.6, 0.1, 28, 2);
  const p = top.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getZ(i), p.getX(i));
    const rr = Math.hypot(p.getX(i), p.getZ(i));
    p.setY(i, p.getY(i) + Math.sin(a * 7) * 0.04 * rr + rr * rr * 0.08);
  }
  top.translate(0, 0.66, 0);
  const tips: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2;
    const rr = 0.25 + (i % 3) * 0.25;
    const t = new THREE.ConeGeometry(0.035, 0.12, 5);
    t.translate(Math.cos(a) * rr, 0.78 + rr * rr * 0.08, Math.sin(a) * rr);
    tips.push(part(t, white, 3, 0.85));
  }
  return mergeGeometries([part(stalk, white, 0, 0.85), part(top, white, 0, 0.85), ...tips])!;
}

function brain() {
  const g = new THREE.SphereGeometry(0.6, 28, 16, 0, Math.PI * 2, 0, Math.PI / 2);
  g.scale(1, 0.62, 0.9);
  return part(g, new THREE.Color(1, 1, 1), 2, 0.4);
}

function fan(r: Rng) {
  const shape = new THREE.Shape();
  shape.moveTo(-0.08, 0);
  shape.bezierCurveTo(-0.9, 0.5, -1.0, 1.3, -0.4, 1.7);
  shape.bezierCurveTo(0.0, 1.85, 0.4, 1.8, 0.75, 1.5);
  shape.bezierCurveTo(1.1, 1.1, 0.7, 0.4, 0.08, 0);
  shape.closePath();
  const g = new THREE.ShapeGeometry(shape, 18);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 2.2 + r.next()) * 0.08);
  g.computeVertexNormals();
  return part(g, new THREE.Color(1, 1, 1), 1, 1.8);
}

function tubes(r: Rng) {
  const parts: THREE.BufferGeometry[] = [];
  const white = new THREE.Color(1, 1, 1);
  for (let i = 0; i < 6; i++) {
    const h = r.range(0.5, 1.4);
    const rad = r.range(0.07, 0.13);
    const g = new THREE.CylinderGeometry(rad, rad * 0.8, h, 10, 3, true);
    g.translate(0, h / 2, 0);
    g.rotateX(r.range(-0.2, 0.2));
    g.rotateZ(r.range(-0.2, 0.2));
    g.translate(r.range(-0.3, 0.3), 0, r.range(-0.3, 0.3));
    parts.push(part(g, white, 0, 1.4));
    const lip = new THREE.TorusGeometry(rad, 0.018, 4, 12);
    lip.rotateX(Math.PI / 2);
    lip.translate(0, h, 0);
    lip.applyMatrix4(new THREE.Matrix4().identity());
    parts.push(part(lip, white, 3, 1.4));
  }
  return mergeGeometries(parts)!;
}

function soft(r: Rng) {
  const parts: THREE.BufferGeometry[] = [];
  const white = new THREE.Color(1, 1, 1);
  for (let i = 0; i < 9; i++) {
    const h = r.range(0.4, 1.1);
    const g = new THREE.ConeGeometry(r.range(0.06, 0.1), h, 7, 4, true);
    g.translate(0, h / 2, 0);
    g.rotateZ(r.range(-0.35, 0.35));
    g.rotateX(r.range(-0.35, 0.35));
    g.translate(r.range(-0.35, 0.35), 0, r.range(-0.35, 0.35));
    parts.push(part(g, white, 0, 1.1));
    const pol = new THREE.SphereGeometry(0.05, 6, 4);
    pol.translate(0, h, 0);
    pol.rotateZ(r.range(-0.35, 0.35));
    parts.push(part(pol, white, 3, 1.1));
  }
  return mergeGeometries(parts)!;
}

let mat: THREE.MeshStandardMaterial | null = null;
function coralMaterial() {
  if (mat) return mat;
  mat = patchMaterial(new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.7, vertexColors: true, side: THREE.DoubleSide }), {
    key: "coral",
    caustics: 1.5,
    noise: true,
    uniforms: { uRayO: U.uRayO, uRayD: U.uRayD, uPointerStrength: U.uPointerStrength },
    varyings: "varying float vH; varying float vKind; varying float vBoost;",
    vertexHead: "attribute float aH; attribute float aKind;",
    vertexBegin: /* glsl */ `
      vH = aH; vKind = aKind;
      #ifdef USE_INSTANCING
        vec3 ip = instanceMatrix[3].xyz;
      #else
        vec3 ip = vec3(0.0);
      #endif
      vec3 wpI = (modelMatrix * vec4(ip, 1.0)).xyz;
      vec3 rel = wpI - uRayO;
      float rd = length(cross(rel, uRayD));
      vBoost = uPointerStrength * smoothstep(3.5, 0.6, rd) * step(0.0, dot(rel, uRayD));
      float ph = dot(ip.xz, vec2(0.37, 0.53));
      float w = aH * aH;
      float amp = 0.06 * (1.0 + vBoost);
      transformed.x += sin(uTime * 6.2831 / 7.0 + ph) * amp * w * 1.6;
      transformed.z += cos(uTime * 6.2831 / 9.0 + ph * 1.7) * amp * w;
    `,
    fragmentColor: /* glsl */ `
      if (vKind > 0.5 && vKind < 1.5) {
        float n = snoise(vec3(vCLocal.xy * 7.0, 3.1));
        float vein = abs(fract(n * 2.5) - 0.5);
        float rung = abs(fract(vCLocal.y * 11.0 + n * 0.6) - 0.5);
        if (vein > 0.16 && rung > 0.1) discard;
      }
      if (vKind > 1.5 && vKind < 2.5) {
        float g = sin(snoise(vCLocal * 7.0) * 14.0);
        diffuseColor.rgb *= 0.55 + 0.45 * smoothstep(-0.3, 0.6, g);
      }
      diffuseColor.rgb *= 1.0 - uHorror * 0.55;
    `,
    fragmentEmissive: /* glsl */ `
      float tip = max(smoothstep(0.7, 1.0, vH) * 0.6, step(2.5, vKind));
      float glow = tip * (0.18 + uBio * 1.3 + vBoost * 0.9) * uEmissive;
      totalEmissiveRadiance += diffuseColor.rgb * glow * 1.6;
      totalEmissiveRadiance += diffuseColor.rgb * vBoost * 0.12;
    `,
  });
  return mat;
}

const PALETTE = ["#EF74BF", "#FF8A5B", "#AE7BF2", "#FDDE67", "#4FE0C0", "#E8B978", "#C23040", "#5DC9EA"];

let protos: THREE.BufferGeometry[] | null = null;
function prototypes() {
  if (protos) return protos;
  const r = rng(4242);
  protos = [branching(r), table(), brain(), fan(r), tubes(r), soft(r)];
  for (const p of protos) p.computeBoundingSphere();
  return protos;
}

export interface HeroCoral {
  position: [number, number, number];
  color: string;
  /** uniform scale; about-room plants are enlarged */
  scale?: number;
  /** prototype index: 0 branching, 1 table, 2 brain, 3 fan, 4 tubes, 5 soft */
  type?: number;
}

/**
 * Room reef (spec object.*.reef: instancedScatter, 90 corals over 50×6 m at [0, -1, -15]) placed on the
 * seabed, plus optional hero corals on pedestals.
 */
export default function Reef({ seed = 1, heroes = [] as HeroCoral[], centre = [0, -1, -15] as [number, number, number], area = [50, 6] as [number, number], count = 90 }) {
  const room = useRoom();
  const quality = useApp((s) => s.quality);
  const extra = quality === "high" ? 70 : quality === "medium" ? 35 : 0;

  const meshes = useMemo(() => {
    const geos = prototypes();
    const material = coralMaterial();
    const r = rng(seed * 131 + 7);
    const buckets: { m: THREE.Matrix4; c: THREE.Color }[][] = geos.map(() => []);
    const place = (x: number, z: number, s: number, type: number, color: THREE.Color) => {
      const y = terrainHeight(room.origin.x + x, room.origin.z + z) - room.origin.y - 0.05;
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(r.range(-0.08, 0.08), r.range(0, Math.PI * 2), r.range(-0.08, 0.08)));
      buckets[type].push({ m: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(s, s, s)), c: color });
    };
    const weights = [0.3, 0.12, 0.14, 0.14, 0.12, 0.18];
    const pickType = () => {
      let u = r.next();
      for (let i = 0; i < weights.length; i++) if ((u -= weights[i]) <= 0) return i;
      return 0;
    };
    for (let i = 0; i < count; i++) {
      const x = centre[0] + r.range(-area[0] / 2, area[0] / 2);
      const z = centre[2] + r.range(-area[1] / 2, area[1] / 2);
      place(x, z, r.range(0.7, 1.6), pickType(), new THREE.Color(r.pick(PALETTE)));
    }
    // sparse outcrops further into the blue
    for (let i = 0; i < extra; i++) {
      const x = r.range(-45, 45);
      const z = r.range(-45, -19);
      place(x, z, r.range(1.0, 2.4), pickType(), new THREE.Color(r.pick(PALETTE)).multiplyScalar(0.85));
    }
    const out = geos.map((g, i) => {
      const list = buckets[i];
      if (!list.length) return null;
      const m = new THREE.InstancedMesh(g, material, list.length);
      list.forEach((b, k) => {
        m.setMatrixAt(k, b.m);
        m.setColorAt(k, b.c);
      });
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.computeBoundingSphere();
      return m;
    });
    // hero corals: large branching sculptures in an accent colour
    const heroMeshes = heroes.map((h, i) => {
      const g = geos[h.type ?? 0] ?? geos[0];
      const m = new THREE.InstancedMesh(g, material, 1);
      const hs = h.scale ?? 1.05;
      m.setMatrixAt(0, new THREE.Matrix4().compose(new THREE.Vector3(...h.position), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, i * 1.3, 0)), new THREE.Vector3(hs, hs, hs)));
      m.setColorAt(0, new THREE.Color(h.color).multiplyScalar(1.15));
      m.computeBoundingSphere();
      return m;
    });
    return [...out, ...heroMeshes].filter((x): x is NonNullable<typeof x> => x !== null);
  }, [seed, heroes, centre, area, count, extra, room.origin]);

  return (
    <group>
      {meshes.map((m, i) => (
        <primitive key={i} object={m} />
      ))}
    </group>
  );
}
