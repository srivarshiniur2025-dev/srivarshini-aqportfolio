"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import type { Tunnel as TunnelDef } from "@/lib/rail";
import { runtime } from "@/state/store";
import { RO_GLASS } from "../env/Ocean";
import { glassMaterial, ledMaterial, metalMaterial, darkMetalMaterial } from "./glass";
import { merge } from "./geometry";

function frames(curve: THREE.Curve<THREE.Vector3>, n: number) {
  const out: { p: THREE.Vector3; t: THREE.Vector3; r: THREE.Vector3; u: THREE.Vector3 }[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i <= n; i++) {
    const s = i / n;
    const p = curve.getPointAt(s);
    const t = curve.getTangentAt(s).normalize();
    const r = new THREE.Vector3().crossVectors(t, up).normalize();
    const u = new THREE.Vector3().crossVectors(r, t).normalize();
    out.push({ p, t, r, u });
  }
  return out;
}

function offsetRibbon(fr: ReturnType<typeof frames>, offU: number, offR: number, width: number, lift = 0) {
  const pos: number[] = [];
  const idx: number[] = [];
  fr.forEach((f, i) => {
    const c = f.p.clone().addScaledVector(f.u, offU + lift).addScaledVector(f.r, offR);
    const a = c.clone().addScaledVector(f.r, -width / 2);
    const b = c.clone().addScaledVector(f.r, width / 2);
    pos.push(a.x, a.y, a.z, b.x, b.y, b.z);
    if (i < fr.length - 1) {
      const k = i * 2;
      idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export default function Tunnel({ def }: { def: TunnelDef }) {
  const group = useRef<THREE.Group>(null);
  const parts = useMemo(() => {
    const curve = def.tubeCurve;
    const len = curve.getLength();
    const R = def.radius;
    const tubeGeo = new THREE.TubeGeometry(curve, Math.ceil(len / 1.2), R, 40, false);
    const glass = glassMaterial({ opacity: 0.035, streaks: 0.8, rim: "#7FE6FF", rimStrength: 0.12 });
    const fr = frames(curve, Math.ceil(len / 0.8));
    // rings every ~5 m
    const ringParts: THREE.BufferGeometry[] = [];
    const ringCount = Math.floor(len / 5);
    for (let i = 1; i < ringCount; i++) {
      const s = i / ringCount;
      const p = curve.getPointAt(s);
      const t = curve.getTangentAt(s).normalize();
      const g = new THREE.TorusGeometry(R + 0.04, 0.09, 6, 48);
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), t);
      g.applyQuaternion(q);
      g.translate(p.x, p.y, p.z);
      ringParts.push(g);
    }
    const rings = merge(ringParts);
    const walk = offsetRibbon(fr, -R + 0.32, 0, 2.6);
    const walkEdges = merge([offsetRibbon(fr, -R + 0.335, -1.33, 0.05), offsetRibbon(fr, -R + 0.335, 1.33, 0.05)]);
    const ceiling = offsetRibbon(fr, R - 0.08, 0, 0.12);
    const rails = merge([offsetRibbon(fr, -R * 0.55, -R * 0.83, 0.06), offsetRibbon(fr, -R * 0.55, R * 0.83, 0.06)]);
    return { tubeGeo, glass, rings, walk, walkEdges, ceiling, rails };
  }, [def]);

  useFrame(() => {
    if (!group.current) return;
    const rc = runtime.roomCoord;
    group.current.visible = rc > def.from - 0.35 && rc < def.to + 0.35;
  });

  return (
    <group ref={group}>
      <mesh geometry={parts.tubeGeo} material={parts.glass} renderOrder={RO_GLASS} frustumCulled={false} />
      <mesh geometry={parts.rings} material={metalMaterial()} frustumCulled={false} />
      <mesh geometry={parts.walk} frustumCulled={false}>
        <meshStandardMaterial color="#0a1a24" roughness={0.3} metalness={0.7} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={parts.walkEdges} material={ledMaterial("#FFD9A0", 2.4)} frustumCulled={false} />
      <mesh geometry={parts.ceiling} material={ledMaterial("#7FE6FF", 1.4)} frustumCulled={false} />
      <mesh geometry={parts.rails} material={darkMetalMaterial()} frustumCulled={false} />
    </group>
  );
}
