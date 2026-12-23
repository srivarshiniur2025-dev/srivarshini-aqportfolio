"use client";

import { useMemo, useRef } from "react";
import * as THREE from "three";
import { paths } from "@/spec";
import { patchMaterial } from "@/lib/materials";
import { runtime, useApp } from "@/state/store";
import { useRoomFrame } from "../Room";
import { PathFollower } from "./path";

let cache: { geo: THREE.BufferGeometry; mat: THREE.Material } | null = null;

/** Unit manta: span x ∈ [-1, 1], nose at -z. aSpan = |x| drives the travelling wing wave; aSurf 0 top / 1 belly. */
function build() {
  if (cache) return cache;
  const NU = 48;
  const NV = 16;
  const pos: number[] = [];
  const span: number[] = [];
  const surf: number[] = [];
  const uvs: number[] = [];
  const idx: number[] = [];
  const le = (a: number) => -0.42 + 0.5 * Math.pow(a, 1.25) - 0.06 * Math.sin(Math.PI * a);
  const te = (a: number) => 0.3 - 0.14 * Math.pow(a, 1.6) + 0.06 * Math.sin(Math.PI * Math.min(1, a * 1.4));
  for (const side of [0, 1]) {
    const base = pos.length / 3;
    for (let i = 0; i <= NU; i++) {
      const u = -1 + (2 * i) / NU;
      const a = Math.abs(u);
      const z0 = le(a);
      const z1 = Math.max(z0 + 0.004, te(a));
      for (let j = 0; j <= NV; j++) {
        const v = j / NV;
        const z = z0 + (z1 - z0) * v;
        const thick = (0.085 * Math.pow(Math.max(0, 1 - a * a), 1.4) + 0.004) * Math.pow(Math.sin(Math.PI * v), 0.6);
        const y = side === 0 ? thick : -thick * 0.55;
        // wing tips curl slightly up and back
        const tipCurl = Math.pow(a, 3) * 0.05;
        pos.push(u, y + tipCurl, z + Math.pow(a, 3) * 0.05);
        span.push(a);
        surf.push(side);
        uvs.push((u + 1) / 2, v);
      }
    }
    for (let i = 0; i < NU; i++)
      for (let j = 0; j < NV; j++) {
        const a = base + i * (NV + 1) + j;
        const b = a + NV + 1;
        if (side === 0) idx.push(a, b, a + 1, a + 1, b, b + 1);
        else idx.push(a, a + 1, b, a + 1, b + 1, b);
      }
  }
  // cephalic fins (two forward lobes) and whip tail
  const extra = (g: THREE.BufferGeometry, m: THREE.Matrix4) => {
    const p = g.attributes.position;
    const base = pos.length / 3;
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m);
      pos.push(v.x, v.y, v.z);
      span.push(Math.min(0.12, Math.abs(v.x)));
      surf.push(v.y < 0 ? 1 : 0);
      uvs.push(0, 0);
    }
    const ix = g.index!.array;
    for (let i = 0; i < ix.length; i++) idx.push(base + ix[i]);
  };
  for (const s of [-1, 1]) {
    const g = new THREE.CapsuleGeometry(0.018, 0.12, 4, 8);
    extra(g, new THREE.Matrix4().compose(new THREE.Vector3(s * 0.1, -0.005, -0.47), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2 - 0.2, 0, s * 0.25)), new THREE.Vector3(1.3, 1, 0.5)));
  }
  {
    const g = new THREE.CylinderGeometry(0.004, 0.012, 0.75, 6, 8);
    extra(g, new THREE.Matrix4().compose(new THREE.Vector3(0, 0, 0.65), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)), new THREE.Vector3(1, 1, 1)));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("aSpan", new THREE.Float32BufferAttribute(span, 1));
  geo.setAttribute("aSurf", new THREE.Float32BufferAttribute(surf, 1));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();

  const mat = patchMaterial(new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.5, metalness: 0.05, side: THREE.DoubleSide }), {
    key: "manta",
    caustics: 1.5,
    noise: true,
    varyings: "varying float vSurf; varying float vSpan;",
    vertexHead: "attribute float aSpan; attribute float aSurf; attribute float aFlap;",
    vertexBegin: /* glsl */ `
      vSurf = aSurf; vSpan = aSpan;
      float lag = aSpan * 1.047 + (position.z + 0.4) * 1.2;
      float amp = mix(0.1, 0.9, pow(aSpan, 1.5)) / 2.3;
      transformed.y += sin(aFlap - lag) * amp * smoothstep(0.08, 0.35, aSpan) + sin(aFlap) * 0.012;
      // whip tail trails the bank
      if (position.z > 0.32) transformed.x += sin(aFlap * 0.5 - position.z * 3.0) * 0.04 * (position.z - 0.32);
    `,
    fragmentColor: /* glsl */ `
      vec3 top = vec3(0.07, 0.085, 0.1);
      vec3 belly = vec3(0.9, 0.92, 0.93);
      // white shoulder chevrons on the back
      float chev = smoothstep(0.08, 0.0, abs(vCLocal.z + 0.18 - abs(vCLocal.x) * 0.45) - 0.05) * smoothstep(0.08, 0.2, abs(vCLocal.x)) * smoothstep(0.55, 0.35, abs(vCLocal.x));
      vec3 c = mix(top, vec3(0.62, 0.66, 0.68), chev * 0.8);
      float spots = step(0.62, snoise(vec3(vCLocal.xz * 9.0, 1.7)));
      vec3 b = mix(belly, vec3(0.12, 0.13, 0.15), spots * smoothstep(0.05, 0.25, abs(vCLocal.x) + vCLocal.z * 0.3));
      b = mix(b, vec3(0.25), smoothstep(0.75, 0.98, vSpan) * 0.6);
      c = mix(c, b, vSurf);
      diffuseColor.rgb *= c;
    `,
    fragmentEmissive: /* glsl */ `
      vec3 Vv = normalize(cameraPosition - vCWorld);
      float rim = pow(1.0 - abs(dot(normalize(vCNormal), Vv)), 3.0);
      totalEmissiveRadiance += vec3(0.36, 0.79, 0.92) * rim * 0.3 * (1.0 - uHorror * 0.7);
      float glowSpots = step(0.62, snoise(vec3(vCLocal.xz * 9.0, 1.7)));
      totalEmissiveRadiance += vec3(0.5, 0.9, 1.0) * glowSpots * vSurf * uBio * 0.5;
    `,
  });
  cache = { geo, mat };
  return cache;
}

/** Two mantas on path.manta.overhead, gliding over the dome with a travelling wing wave. */
export default function Mantas({ count = 2, span = 4.6 }: { count?: number; span?: number }) {
  const c = useMemo(build, []);
  const p = paths["path.manta.overhead"];
  const rays = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        const g = c.geo.clone();
        const n = g.attributes.position.count;
        const flap = new THREE.Float32BufferAttribute(new Float32Array(n), 1).setUsage(THREE.DynamicDrawUsage);
        g.setAttribute("aFlap", flap);
        return {
          f: new PathFollower(p.points, p.cycleSec, i * 0.5, 22),
          g,
          flap,
          ph: i * 2.1,
          scale: (span / 2) * (i === 0 ? 1.08 : 0.92),
          yOff: i * 1.4,
        };
      }),
    [c, count, span, p],
  );
  const refs = useRef<(THREE.Mesh | null)[]>([]);
  const tmp = useMemo(() => ({ pos: new THREE.Vector3(), q: new THREE.Quaternion() }), []);

  useRoomFrame((_, dt) => {
    const t = runtime.time;
    const abyss = useApp.getState().mode === "mode.abyss";
    rays.forEach((r, i) => {
      const m = refs.current[i];
      if (!m) return;
      m.visible = !abyss || i === 0;
      r.f.pose(t, dt, tmp.pos, tmp.q, (_u, out) => out.set(0, r.yOff + (abyss ? 8 : 0), abyss ? -18 : 0));
      m.position.copy(tmp.pos);
      m.quaternion.slerp(tmp.q, Math.min(1, dt * 1.6));
      r.ph += dt * runtime.speed * ((Math.PI * 2) / 5.5);
      (r.flap.array as Float32Array).fill(r.ph);
      r.flap.needsUpdate = true;
    });
  });

  return (
    <group>
      {rays.map((r, i) => (
        <mesh key={i} ref={(el) => void (refs.current[i] = el)} geometry={r.g} material={c.mat} scale={r.scale} frustumCulled={false} />
      ))}
    </group>
  );
}
