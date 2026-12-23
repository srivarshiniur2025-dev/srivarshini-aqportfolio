"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { paths } from "@/spec";
import { U } from "@/lib/atmosphere";
import { audio } from "@/lib/audio";
import { patchMaterial } from "@/lib/materials";
import { runtime, useApp } from "@/state/store";
import { useRoom, useRoomFrame } from "../Room";
import { builder, finish, loft, membrane, sphere } from "./build";
import { PathFollower, curve1 } from "./path";

const L = 14;
const swim: THREE.IUniform<number> = { value: 0 };

let cache: { body: THREE.BufferGeometry; fin: THREE.BufferGeometry; mat: THREE.Material; finMat: THREE.Material } | null = null;

function build() {
  if (cache) return cache;
  const b = builder();
  const w = curve1([
    [0, 0.05],
    [0.03, 0.5],
    [0.1, 0.95],
    [0.2, 1.42],
    [0.3, 1.7],
    [0.42, 1.62],
    [0.55, 1.32],
    [0.66, 0.95],
    [0.76, 0.58],
    [0.85, 0.3],
    [0.93, 0.16],
    [1, 0.1],
  ]);
  const h = curve1([
    [0, 0.05],
    [0.03, 0.38],
    [0.1, 0.72],
    [0.2, 1.18],
    [0.3, 1.48],
    [0.42, 1.5],
    [0.55, 1.36],
    [0.66, 1.12],
    [0.76, 0.82],
    [0.85, 0.52],
    [0.93, 0.3],
    [1, 0.14],
  ]);
  const y = curve1([
    [0, -0.25],
    [0.12, -0.2],
    [0.3, 0],
    [0.7, 0.08],
    [1, 0.12],
  ]);
  loft(b, L, { w, h, y, flat: (t) => (t < 0.5 ? 0.7 : 0.2) }, 72, 32, 0, 1);
  membrane(
    b,
    [
      [1.3, 1.0],
      [2.0, 1.62],
      [2.4, 1.55],
      [2.85, 0.9],
    ],
    L,
    1,
  );
  const half: [number, number][] = [
    [6.3, 0.16],
    [6.75, 1.1],
    [7.15, 1.95],
    [7.5, 2.4],
    [7.62, 2.28],
    [7.46, 1.86],
    [7.55, 1.44],
    [7.4, 1.02],
    [7.48, 0.62],
    [7.32, 0.26],
    [7.42, 0.0],
  ];
  const fluke: [number, number][] = [...half, ...half.slice(0, -1).reverse().map(([z, x]) => [z, -x] as [number, number])];
  membrane(b, fluke, L, 4, { plane: "zx", y: 0.1 });
  for (const s of [-1, 1]) sphere(b, [s * 1.4, -0.45, -3.9], [0.1, 0.09, 0.12], L, 2, 10);
  const body = finish(b);
  const pos = body.attributes.position as THREE.BufferAttribute;
  const tAttr = body.attributes.aT as THREE.BufferAttribute;
  const partAttr = body.attributes.aPart as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    if (partAttr.getX(i) !== 0) continue;
    const t = tAttr.getX(i);
    if (t > 0.02 && t < 0.2 && pos.getY(i) > 0.1) {
      const k = Math.sin(pos.getX(i) * 7) * Math.sin(pos.getZ(i) * 6.5);
      if (k > 0.6) pos.setY(i, pos.getY(i) + (k - 0.6) * 0.18);
    }
  }
  body.computeVertexNormals();

  // long pectoral flipper; knobbed leading edge on +x (becomes forward once rotated)
  const fb = builder();
  const FL = 4.4;
  loft(
    fb,
    FL,
    {
      w: (t) => 0.34 * Math.sin(Math.PI * Math.min(1, 0.15 + t * 0.9)) * (1 - t * 0.55) + 0.03,
      h: (t) => 0.07 * (1 - t * 0.7) + 0.01,
    },
    32,
    12,
  );
  const fin = finish(fb);
  const fp = fin.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < fp.count; i++) {
    const x = fp.getX(i);
    if (x > 0) fp.setX(i, x + Math.max(0, Math.sin(fp.getZ(i) * 9)) * 0.06);
  }
  fin.translate(0, 0, FL / 2);
  fin.computeVertexNormals();

  const mat = patchMaterial(new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.55, metalness: 0.05, side: THREE.DoubleSide }), {
    key: "whale",
    caustics: 1.4,
    noise: true,
    uniforms: { uSwim: swim },
    varyings: "varying float vT; varying float vPart;",
    vertexHead: "attribute float aT; attribute float aPart;",
    vertexBegin: /* glsl */ `
      vT = aT; vPart = aPart;
      float k = 6.2831 * ${(L / 18).toFixed(4)};
      float amp = 0.35 * (0.12 + 1.7 * aT * aT);
      transformed.y += sin(aT * k - uSwim) * amp - sin(-uSwim) * 0.35 * 0.12;
      float fl = smoothstep(0.88, 1.02, aT);
      float pitch = sin(0.95 * k - uSwim - 1.1) * radians(14.0);
      transformed.y += max(0.0, transformed.z - 6.2) * tan(pitch) * fl;
    `,
    fragmentColor: /* glsl */ `
      vec3 top = vec3(0.075, 0.105, 0.13);
      vec3 belly = vec3(0.68, 0.74, 0.76);
      float under = smoothstep(0.15, -0.55, vCLocal.y - (vT < 0.5 ? -0.2 : 0.05));
      float mott = snoise(vCLocal * 1.6) * 0.5 + 0.5;
      vec3 c = mix(top * (0.8 + mott * 0.4), belly * (0.75 + mott * 0.3), under);
      float pleat = smoothstep(0.55, 0.95, abs(sin(vCLocal.x * 9.0))) * under * step(vT, 0.48) * smoothstep(0.02, 0.1, vT);
      c *= 1.0 - pleat * 0.45;
      float scar = smoothstep(0.985, 1.0, sin(vCLocal.z * 3.0 + snoise(vCLocal * 0.7) * 6.0)) * (1.0 - under);
      c = mix(c, vec3(0.55, 0.6, 0.62), scar * 0.5);
      float barn = step(0.72, snoise(vCLocal * 5.0)) * smoothstep(0.25, 0.0, vT);
      c = mix(c, vec3(0.8, 0.8, 0.75), barn * 0.7);
      if (vPart > 3.5) c = mix(top, belly, smoothstep(0.0, -0.1, vCNormal.y) * 0.9);
      if (vPart > 1.5 && vPart < 2.5) c = vec3(0.01);
      diffuseColor.rgb *= c;
    `,
    fragmentEmissive: /* glsl */ `
      vec3 Vv = normalize(cameraPosition - vCWorld);
      float rim = pow(1.0 - abs(dot(normalize(vCNormal), Vv)), 3.0);
      totalEmissiveRadiance += vec3(0.36, 0.79, 0.92) * rim * (0.22 + uBio * 0.5) * uEmissive;
      totalEmissiveRadiance += vec3(0.8, 0.95, 1.0) * uBio * step(0.985, hash12(floor(vCLocal.xz * 3.0))) * 0.8;
    `,
  });
  const finMat = patchMaterial(new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.55, metalness: 0.05, side: THREE.DoubleSide }), {
    key: "whaleFin",
    caustics: 1.2,
    noise: true,
    fragmentColor: /* glsl */ `
      float m = snoise(vCLocal * 2.4) * 0.5 + 0.5;
      vec3 c = mix(vec3(0.62, 0.68, 0.7), vec3(0.14, 0.18, 0.21), smoothstep(0.2, 0.8, m) * smoothstep(-0.02, 0.05, vCLocal.y));
      diffuseColor.rgb *= c;
    `,
    fragmentEmissive: /* glsl */ `
      vec3 Vv = normalize(cameraPosition - vCWorld);
      totalEmissiveRadiance += vec3(0.36, 0.79, 0.92) * pow(1.0 - abs(dot(normalize(vCNormal), Vv)), 3.0) * 0.22;
    `,
  });
  cache = { body, fin, mat, finMat };
  return cache;
}

/**
 * Humpback whale on path.whale.grand (140 s loop). The close pass over the dome (event.whaleClosePass) is
 * forced on the first cycle, then happens with p = 0.4 per cycle; otherwise the loop is pushed out into the blue.
 */
export default function Whale({ phase = 0.21, shadow = true, stayClose = false }: { phase?: number; shadow?: boolean; stayClose?: boolean }) {
  const room = useRoom();
  const group = useRef<THREE.Group>(null);
  const fins = useRef<(THREE.Group | null)[]>([]);
  const g = useMemo(build, []);
  const follower = useMemo(() => {
    const p = paths["path.whale.grand"];
    return new PathFollower(p.points, p.cycleSec, phase, 12);
  }, [phase]);
  const state = useRef({ cycle: Number.NaN, first: Number.NaN, close: true, called: false, swim: 0, far: 0 });
  const tmp = useMemo(() => ({ p: new THREE.Vector3(), q: new THREE.Quaternion(), dome: new THREE.Vector3(0, 9, -4) }), []);
  const predator = useMemo(() => new THREE.Vector3(1e4, 0, 0), []);

  useEffect(() => {
    runtime.predators.push(predator);
    return () => {
      const i = runtime.predators.indexOf(predator);
      if (i >= 0) runtime.predators.splice(i, 1);
      predator.set(1e4, 0, 0);
    };
  }, [predator]);

  useRoomFrame((_, dt) => {
    const t = runtime.time;
    const s = state.current;
    const cycle = Math.floor(t / follower.cycle + follower.phase);
    const calm = useApp.getState().mode === "mode.calm";
    if (cycle !== s.cycle) {
      if (Number.isNaN(s.first)) s.first = cycle;
      s.cycle = cycle;
      const hsh = Math.sin(cycle * 91.7 + room.index * 13.1) * 43758.5;
      s.close = cycle === s.first || hsh - Math.floor(hsh) < 0.4;
      s.called = false;
    }
    const farTarget = (stayClose || s.close) && !calm ? 0 : 1;
    s.far += (farTarget - s.far) * Math.min(1, dt * 0.25);
    follower.pose(t, dt, tmp.p, tmp.q, (u, out) => {
      const w = Math.sin(Math.PI * THREE.MathUtils.clamp((u - 0.05) / 0.6, 0, 1));
      out.set(0, 7 * w * s.far, -24 * w * s.far);
    });
    const grp = group.current;
    if (!grp) return;
    if (stayClose) {
      grp.position.set(0.2, 7.7 + Math.sin(t * 0.35) * 0.15, -16);
      grp.rotation.set(0.02, Math.PI * 0.85, Math.sin(t * 0.4) * 0.03);
      grp.scale.setScalar(1.35);
    } else {
      grp.position.copy(tmp.p);
      grp.quaternion.copy(tmp.q);
    }
    s.swim += dt * runtime.speed * ((Math.PI * 2) / 7);
    swim.value = s.swim;
    const fa = Math.sin((t / 11) * Math.PI * 2);
    for (const f of fins.current) f?.rotation.set(THREE.MathUtils.degToRad(8 * fa), -0.6, -0.55 + THREE.MathUtils.degToRad(12 * fa));

    predator.copy(grp.position).add(room.origin);
    runtime.whale.copy(predator);
    if (shadow) {
      const close = 1 - THREE.MathUtils.smoothstep(tmp.p.distanceTo(tmp.dome), 14, 30);
      runtime.whaleCloseness = close;
      U.uWhaleShadow.value += (close - U.uWhaleShadow.value) * Math.min(1, dt * 0.6);
      if (close > 0.45 && !s.called) {
        s.called = true;
        audio.whaleCall();
      }
    }
  });

  return (
    <group ref={group}>
      <mesh geometry={g.body} material={g.mat} frustumCulled={false} />
      {[1, -1].map((side, i) => (
        <group key={side} scale={[side, 1, 1]}>
          <group position={[1.3, -0.7, -2.6]}>
            <group ref={(el) => void (fins.current[i] = el)}>
              <mesh geometry={g.fin} material={g.finMat} rotation={[0, Math.PI / 2, 0]} />
            </group>
          </group>
        </group>
      ))}
    </group>
  );
}
