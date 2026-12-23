"use client";

import { useMemo, useRef } from "react";
import * as THREE from "three";
import { patchMaterial } from "@/lib/materials";
import { runtime, useApp } from "@/state/store";
import { localRay, useRoom, useRoomFrame } from "../Room";
import { builder, finish, loft, membrane, sphere } from "./build";

const flare: THREE.IUniform<number> = { value: 0 };
let cache: { geo: THREE.BufferGeometry; mat: THREE.Material } | null = null;

/** Betta: small body (L = 1, scaled to 0.3 m) with oversized veil fins that flow like cloth. */
function build() {
  if (cache) return cache;
  const b = builder();
  const L = 1;
  loft(
    b,
    L,
    {
      w: (t) => 0.085 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.05)), 0.75) + 0.01,
      h: (t) => 0.13 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.05)), 0.7) * (1 - 0.45 * Math.max(0, t - 0.6)) + 0.012,
    },
    28,
    14,
    0,
    0.82,
  );
  // caudal: huge half-moon veil
  const caudal: [number, number][] = [];
  for (let i = 0; i <= 24; i++) {
    const a = -Math.PI / 2 + (i / 24) * Math.PI;
    const r = 0.72 + 0.06 * Math.sin(i * 1.7);
    caudal.push([0.3 + Math.cos(a) * r, Math.sin(a) * r * 0.95]);
  }
  caudal.push([0.3, -0.05], [0.26, 0], [0.3, 0.05]);
  membrane(b, [[0.28, 0.06], ...caudal.slice().reverse(), [0.28, -0.06]], L, 4);
  // dorsal: long trailing sail
  membrane(
    b,
    [
      [-0.12, 0.11],
      [-0.02, 0.32],
      [0.2, 0.52],
      [0.45, 0.6],
      [0.55, 0.42],
      [0.32, 0.1],
    ],
    L,
    1,
  );
  // anal: deep curtain
  membrane(
    b,
    [
      [-0.12, -0.1],
      [0.0, -0.38],
      [0.22, -0.6],
      [0.44, -0.62],
      [0.5, -0.4],
      [0.3, -0.09],
    ],
    L,
    1,
  );
  // pelvic streamers
  for (const s of [-1, 1])
    membrane(
      b,
      [
        [-0.22, -0.08],
        [-0.1, -0.42],
        [-0.06, -0.44],
        [-0.16, -0.08],
      ],
      L,
      1,
      { x: s * 0.03 },
    );
  for (const s of [-1, 1]) sphere(b, [s * 0.055, 0.03, -0.38], [0.025, 0.028, 0.028], L, 2, 10);
  const geo = finish(b);
  // flexibility: 0 at the body edge → 1 at the fin margins
  const p = geo.attributes.position as THREE.BufferAttribute;
  const part = geo.attributes.aPart as THREE.BufferAttribute;
  const flex = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const pt = part.getX(i);
    if (pt === 4) flex[i] = THREE.MathUtils.clamp((p.getZ(i) - 0.28) / 0.75, 0, 1);
    else if (pt === 1) flex[i] = THREE.MathUtils.clamp((Math.abs(p.getY(i)) - 0.1) / 0.5, 0, 1);
  }
  geo.setAttribute("aFlex", new THREE.Float32BufferAttribute(flex, 1));

  const mat = patchMaterial(
    new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.3, metalness: 0.2, side: THREE.DoubleSide, transparent: true }),
    {
      key: "betta",
      caustics: 0.8,
      noise: true,
      uniforms: { uFlare: flare },
      varyings: "varying float vPart; varying float vFlex;",
      vertexHead: "attribute float aT; attribute float aPart; attribute float aFlex;",
      vertexBegin: /* glsl */ `
        vPart = aPart; vFlex = aFlex;
        float sw = sin(uTime * 6.2831 / 2.2 - aT * 5.0);
        transformed.x += sw * 0.04 / 0.3 * aT * aT * 0.6;
        if (aFlex > 0.0) {
          float f = aFlex * aFlex;
          // fins flare outward when selected
          float fl = 0.3 * uFlare * aFlex;
          transformed.y += transformed.y * fl;
          if (aPart > 3.5) transformed.z += (transformed.z - 0.28) * fl;
          float n = snoise(vec3(position.zy * 1.6, uTime * 0.2));
          transformed.x += (sin(uTime * 6.2831 / 5.0 + position.z * 4.0 + position.y * 3.0) * 0.6 + n * 0.5) * 0.22 / 0.3 * 0.35 * f;
          transformed.y += sin(uTime * 1.3 + position.z * 5.0) * 0.04 * f;
        }
      `,
      fragmentColor: /* glsl */ `
        vec3 body = mix(vec3(0.16, 0.12, 0.55), vec3(0.55, 0.2, 0.65), smoothstep(-0.1, 0.12, vCLocal.y));
        vec3 fin = mix(vec3(0.94, 0.45, 0.75), vec3(0.55, 0.25, 0.85), vFlex);
        float rays = 0.85 + 0.15 * sin(atan(vCLocal.y, vCLocal.z - 0.28) * 60.0);
        vec3 c = vPart < 0.5 ? body : fin * rays;
        c = mix(c, vec3(0.08, 0.02, 0.12), smoothstep(0.85, 1.0, vFlex) * 0.5);
        if (vPart > 1.5 && vPart < 2.5) c = vec3(0.02);
        diffuseColor.rgb *= c;
      `,
      fragmentEmissive: /* glsl */ `
        vec3 Vv = normalize(cameraPosition - vCWorld);
        float fr = pow(1.0 - abs(dot(normalize(vCNormal), Vv)), 2.0);
        // light passing through thin fins
        totalEmissiveRadiance += diffuseColor.rgb * vFlex * 0.35 + vec3(0.5, 0.3, 0.9) * fr * 0.25;
        totalEmissiveRadiance += vec3(0.937, 0.455, 0.749) * smoothstep(0.75, 1.0, vFlex) * (uBio * 1.4);
      `,
      fragmentEnd: /* glsl */ `
        gl_FragColor.a = vPart < 0.5 || (vPart > 1.5 && vPart < 2.5) ? 1.0 : mix(0.92, 0.55, vFlex);
      `,
    },
  );
  cache = { geo, mat };
  return cache;
}

/** Wanders the tank-local volume of tank.w3, turns at the wall, faces the pointer, flares on selection. */
export default function Betta({ base, selectId, scale = 0.34 }: { base: [number, number, number]; selectId: string; scale?: number }) {
  const room = useRoom();
  const c = useMemo(build, []);
  const mesh = useRef<THREE.Mesh>(null);
  const st = useRef({ pos: new THREE.Vector3(0, 3.8, 0), vel: new THREE.Vector3(0.05, 0, 0), target: new THREE.Vector3(0, 3.8, 0), next: 0, yaw: 0, pitch: 0 });
  const tmp = useMemo(() => ({ ray: new THREE.Ray(), cp: new THREE.Vector3(), v: new THREE.Vector3(), b: new THREE.Vector3(...base) }), [base]);

  useRoomFrame((_, dt) => {
    const m = mesh.current;
    if (!m) return;
    const s = st.current;
    const t = runtime.time;
    const app = useApp.getState();
    m.visible = app.mode !== "mode.abyss";
    const selected = app.selection?.id === selectId;
    flare.value += ((selected ? 1 : 0) - flare.value) * Math.min(1, dt * (selected ? 1.6 : 0.8));
    if (t > s.next || s.pos.distanceTo(s.target) < 0.15) {
      s.next = t + 4 + Math.random() * 4;
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * Math.max(0.12, 1.28 - scale * 1.05);
      s.target.set(Math.cos(a) * r, 3.15 + Math.random() * 1.5, Math.sin(a) * r);
    }
    if (selected) {
      tmp.v.copy(runtime.cameraPos).sub(room.origin).sub(tmp.b).setY(0).normalize().multiplyScalar(0.5);
      s.target.set(tmp.v.x, 2.4, tmp.v.z);
    }
    tmp.v.copy(s.target).sub(s.pos);
    s.vel.addScaledVector(tmp.v, dt * 0.25).multiplyScalar(Math.exp(-dt * 0.8));
    if (s.vel.length() > 0.3) s.vel.setLength(0.3);
    s.pos.addScaledVector(s.vel, dt * runtime.speed);
    const rr = Math.hypot(s.pos.x, s.pos.z);
    const limit = Math.max(0.12, 1.28 - scale * 1.05);
    if (rr > limit) {
      s.pos.x *= limit / rr;
      s.pos.z *= limit / rr;
    }
    s.pos.y = THREE.MathUtils.clamp(s.pos.y, 2.9, 5.0);
    let yaw = s.vel.lengthSq() > 1e-4 ? Math.atan2(-s.vel.x, -s.vel.z) : s.yaw;
    // face the pointer (max 35°) or the visitor when displaying
    if (runtime.pointerActive || selected) {
      localRay(room, tmp.ray);
      tmp.v.copy(s.pos).add(tmp.b);
      tmp.ray.closestPointToPoint(tmp.v, tmp.cp);
      const toward = selected ? runtime.cameraPos.clone().sub(room.origin) : tmp.cp;
      const yawP = Math.atan2(-(toward.x - tmp.v.x), -(toward.z - tmp.v.z));
      if (selected || tmp.cp.distanceTo(tmp.v) < 3) {
        const d = Math.atan2(Math.sin(yawP - yaw), Math.cos(yawP - yaw));
        yaw += THREE.MathUtils.clamp(d, -0.61, 0.61) * (selected ? 1.6 : 1);
      }
    }
    const turnRate = app.mode === "mode.calm" ? 0.6 : 1.4;
    const dy = Math.atan2(Math.sin(yaw - s.yaw), Math.cos(yaw - s.yaw));
    s.yaw += dy * Math.min(1, dt * turnRate);
    s.pitch += (THREE.MathUtils.clamp(s.vel.y * 2, -0.3, 0.3) - s.pitch) * Math.min(1, dt * 2);
    m.position.copy(s.pos).add(tmp.b);
    m.rotation.set(s.pitch, s.yaw, Math.sin(t * 0.7) * 0.05, "YXZ");
  });

  return <mesh ref={mesh} geometry={c.geo} material={c.mat} scale={scale} frustumCulled={false} renderOrder={3} />;
}
