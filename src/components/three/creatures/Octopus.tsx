"use client";

import { useMemo, useRef } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { patchMaterial } from "@/lib/materials";
import { audio } from "@/lib/audio";
import { runtime, useApp } from "@/state/store";
import { localRay, useRoom, useRoomFrame } from "../Room";

const ARMS = 8;
const SEGS = 28;
const RADIAL = 10;
const ARM_LEN = 0.85;

const U_ = {
  uSolve: { value: 0 } as THREE.IUniform<number>,
  uGold: { value: 0 } as THREE.IUniform<number>,
  uBreath: { value: 1 } as THREE.IUniform<number>,
};

function armGeometry() {
  const s: number[] = [];
  const th: number[] = [];
  const arm: number[] = [];
  const pos: number[] = [];
  const idx: number[] = [];
  for (let a = 0; a < ARMS; a++) {
    const base = s.length;
    for (let i = 0; i <= SEGS; i++)
      for (let j = 0; j <= RADIAL; j++) {
        s.push(i / SEGS);
        th.push((j / RADIAL) * Math.PI * 2);
        arm.push(a);
        pos.push(0, 0, 0);
      }
    for (let i = 0; i < SEGS; i++)
      for (let j = 0; j < RADIAL; j++) {
        const p = base + i * (RADIAL + 1) + j;
        const q = p + RADIAL + 1;
        idx.push(p, q, p + 1, p + 1, q, q + 1);
      }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(new Float32Array(pos.length), 3));
  g.setAttribute("aS", new THREE.Float32BufferAttribute(s, 1));
  g.setAttribute("aTh", new THREE.Float32BufferAttribute(th, 1));
  g.setAttribute("aArm", new THREE.Float32BufferAttribute(arm, 1));
  g.setIndex(idx);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2);
  return g;
}

const ARM_GLSL = /* glsl */ `
  attribute float aS; attribute float aTh; attribute float aArm;
  float armPhi(float s, float k0, float k1, float phi0) { return phi0 - k0 * s + k1 * s * s; }
`;

const ARM_VERTEX = /* glsl */ `
  float alpha = aArm / ${ARMS.toFixed(1)} * 6.2831 + 0.39;
  vec3 R = vec3(cos(alpha), 0.0, sin(alpha));
  float ph = uTime * 6.2831 / 8.0 + aArm * 1.3;
  float k0 = 1.5 + 0.55 * sin(ph);
  float k1 = 3.2 + 1.6 * sin(ph * 1.3 + 1.0 + aArm);
  float phi0 = -0.35 + 0.2 * sin(ph * 0.7 + aArm * 2.0);
  // front arms (toward +z) reach for the cube while solving
  float front = (aArm == 1.0 || aArm == 2.0) ? uSolve : 0.0;
  k0 = mix(k0, 0.35, front); k1 = mix(k1, 1.6 + 0.6 * sin(uTime * 2.0 + aArm), front); phi0 = mix(phi0, 0.05, front);
  float sEnd = aS;
  vec3 p = R * 0.1;
  vec3 T = vec3(0.0);
  vec3 Rr = R;
  const int N = 18;
  for (int i = 0; i < N; i++) {
    float si = (float(i) + 0.5) / float(N) * sEnd;
    float yaw = 0.35 * sin(ph * 0.9 + si * 3.0 + aArm) * si + mix(0.0, (aArm == 1.0 ? 0.25 : -0.25), front);
    float cy = cos(yaw), sy = sin(yaw);
    Rr = vec3(R.x * cy - R.z * sy, 0.0, R.x * sy + R.z * cy);
    float phi = armPhi(si, k0, k1, phi0);
    T = Rr * cos(phi) + vec3(0.0, 1.0, 0.0) * sin(phi);
    p += T * (sEnd / float(N)) * ${ARM_LEN.toFixed(2)};
  }
  if (sEnd < 1e-4) { T = R * cos(phi0) + vec3(0.0, sin(phi0), 0.0); }
  vec3 side = normalize(vec3(-Rr.z, 0.0, Rr.x));
  vec3 Nn = normalize(cross(side, T));
  float rad = 0.078 * pow(1.0 - aS, 0.85) + 0.006;
  vec3 ring = side * cos(aTh) + Nn * sin(aTh);
  transformed = p + ring * rad;
  objectNormal = ring;
  #ifndef FLAT_SHADED
    vNormal = normalize(normalMatrix * ring);
  #endif
  vArmS = aS; vArmTh = sin(aTh);
`;

let cache: {
  arms: THREE.BufferGeometry;
  armMat: THREE.Material;
  mantle: THREE.BufferGeometry;
  skinMat: THREE.Material;
  cubie: THREE.BufferGeometry;
} | null = null;
const CACHE_REV = 4;
let cacheRev = 0;

const SKIN = /* glsl */ `
  float chrom = snoise(vCLocal * 26.0 + uTime * 0.15) * 0.5 + 0.5;
  vec3 skin = mix(vec3(0.62, 0.2, 0.12), vec3(0.85, 0.42, 0.24), chrom);
  skin = mix(skin, vec3(0.9, 0.68, 0.3), uGold);
  skin *= 1.0 - uHorror * 0.92;
`;

function build() {
  if (cache && cacheRev === CACHE_REV) return cache;
  cacheRev = CACHE_REV;
  const arms = armGeometry();
  const armMat = patchMaterial(new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.45, metalness: 0.05 }), {
    key: "octoArms",
    caustics: 0.9,
    noise: true,
    uniforms: { uSolve: U_.uSolve, uGold: U_.uGold },
    varyings: "varying float vArmS; varying float vArmTh;",
    vertexHead: ARM_GLSL,
    vertexBegin: ARM_VERTEX,
    fragmentColor: /* glsl */ `
      ${SKIN}
      // suckers along the underside
      float row = fract(vArmS * 46.0);
      float suck = smoothstep(0.35, 0.15, abs(row - 0.5)) * smoothstep(-0.45, -0.85, vArmTh);
      skin = mix(skin, vec3(0.95, 0.8, 0.72) * (1.0 - uHorror * 0.9), suck * 0.85);
      diffuseColor.rgb *= skin;
    `,
    fragmentEmissive: /* glsl */ `
      float row2 = fract(vArmS * 46.0);
      float suck2 = smoothstep(0.35, 0.15, abs(row2 - 0.5)) * smoothstep(-0.45, -0.85, vArmTh);
      totalEmissiveRadiance += mix(vec3(0.72, 0.32, 0.16), vec3(0.9, 0.68, 0.3), uGold) * 0.34;
      totalEmissiveRadiance += vec3(0.68, 0.48, 0.95) * suck2 * uBio * 1.5;
      totalEmissiveRadiance += vec3(0.91, 0.73, 0.47) * uSolve * 0.18;
    `,
  });
  // mantle + head as one lathe
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 24; i++) {
    const a = i / 24;
    const y = -0.12 + a * 0.6;
    const r = Math.max(0.002, Math.sin(Math.PI * Math.min(1, a * 1.02)) * (a < 0.35 ? 0.16 + a * 0.12 : 0.2 * (1 - (a - 0.35) * 0.6)));
    pts.push(new THREE.Vector2(r, y));
  }
  const mantle = new THREE.LatheGeometry(pts, 32);
  mantle.rotateX(-0.45);
  const skinMat = patchMaterial(new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.4, metalness: 0.05 }), {
    key: "octoSkin",
    caustics: 1.0,
    noise: true,
    uniforms: { uGold: U_.uGold, uBreath: U_.uBreath },
    vertexBegin: /* glsl */ `
      float br = smoothstep(0.0, 0.3, position.y + 0.05);
      transformed.xz *= mix(1.0, uBreath, br);
      transformed.y += (uBreath - 1.0) * 0.4 * br;
      transformed += normal * snoise(position * 18.0) * 0.006;
    `,
    fragmentColor: /* glsl */ `
      ${SKIN}
      diffuseColor.rgb *= skin;
    `,
    fragmentEmissive: /* glsl */ `
      vec3 Vv = normalize(cameraPosition - vCWorld);
      totalEmissiveRadiance += mix(vec3(0.72, 0.32, 0.16), vec3(0.9, 0.68, 0.3), uGold) * 0.38;
      totalEmissiveRadiance += vec3(0.91, 0.73, 0.47) * pow(1.0 - abs(dot(normalize(vCNormal), Vv)), 3.0) * 0.35;
    `,
  });
  const cubie = new RoundedBoxGeometry(0.105, 0.105, 0.105, 2, 0.014);
  cache = { arms, armMat, mantle, skinMat, cubie };
  return cache;
}

/** 3×3 gold puzzle cube: slow 24 s turntable; layers twist 90° over 0.6 s on click (or while solving). */
function PuzzleCube({ position }: { position: [number, number, number] }) {
  const c = useMemo(build, []);
  const group = useRef<THREE.Group>(null);
  const cube = useMemo(() => {
    const mat = new THREE.MeshStandardMaterial({ color: "#E8B978", metalness: 0.92, roughness: 0.22, emissive: "#3a2508", emissiveIntensity: 0.6 });
    const mesh = new THREE.InstancedMesh(c.cubie, mat, 27);
    const cubies: THREE.Matrix4[] = [];
    for (let x = -1; x <= 1; x++)
      for (let y = -1; y <= 1; y++)
        for (let z = -1; z <= 1; z++) {
          const m = new THREE.Matrix4().makeTranslation(x * 0.112, y * 0.112, z * 0.112);
          cubies.push(m);
        }
    cubies.forEach((m, i) => mesh.setMatrixAt(i, m));
    return { mesh, cubies };
  }, [c]);
  const twist = useRef<{ axis: THREE.Vector3; layer: number; start: number; members: number[]; dir: number } | null>(null);
  const tmp = useMemo(() => ({ q: new THREE.Quaternion(), m: new THREE.Matrix4(), p: new THREE.Vector3() }), []);
  const lastAuto = useRef(0);

  const startTwist = (t: number) => {
    if (twist.current) return;
    const axes = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
    const ai = Math.floor(Math.random() * 3);
    const axis = axes[ai];
    const layer = Math.floor(Math.random() * 3) - 1;
    const members: number[] = [];
    cube.cubies.forEach((m, i) => {
      tmp.p.setFromMatrixPosition(m);
      if (Math.round(tmp.p.dot(axis) / 0.112) === layer) members.push(i);
    });
    twist.current = { axis, layer, start: t, members, dir: Math.random() < 0.5 ? 1 : -1 };
    audio.tick();
  };

  useRoomFrame(() => {
    const t = runtime.time;
    if (group.current) group.current.rotation.y = ((t / 24) * Math.PI * 2) % (Math.PI * 2);
    if (U_.uSolve.value > 0.6 && t - lastAuto.current > 1.4) {
      lastAuto.current = t;
      startTwist(performance.now() / 1000);
    }
    const tw = twist.current;
    if (!tw) return;
    const u = Math.min(1, (performance.now() / 1000 - tw.start) / 0.6);
    const e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
    tmp.q.setFromAxisAngle(tw.axis, (e * Math.PI) / 2 * tw.dir);
    tmp.m.makeRotationFromQuaternion(tmp.q);
    for (const i of tw.members) {
      const m = tmp.m.clone().multiply(cube.cubies[i]);
      cube.mesh.setMatrixAt(i, m);
    }
    cube.mesh.instanceMatrix.needsUpdate = true;
    if (u >= 1) {
      for (const i of tw.members) {
        const m = tmp.m.clone().multiply(cube.cubies[i]);
        // snap translation to the grid to avoid drift
        tmp.p.setFromMatrixPosition(m);
        tmp.p.set(Math.round(tmp.p.x / 0.112) * 0.112, Math.round(tmp.p.y / 0.112) * 0.112, Math.round(tmp.p.z / 0.112) * 0.112);
        m.setPosition(tmp.p);
        cube.cubies[i].copy(m);
      }
      twist.current = null;
    }
  });

  return (
    <group ref={group} position={position}>
      <primitive
        object={cube.mesh}
        onClick={(e: { stopPropagation: () => void }) => {
          e.stopPropagation();
          // twist uses wall-clock so a paused aquarium still answers clicks
          if (!twist.current) {
            startTwist(performance.now() / 1000);
          }
        }}
      />
    </group>
  );
}

/** Octopus perched on a rock in tank.w4 (anchor [0, 1.8, 0]); watches the pointer and solves the cube when selected. */
export default function Octopus({ base, selectId, facing = 0 }: { base: [number, number, number]; selectId: string; facing?: number }) {
  const c = useMemo(build, []);
  const room = useRoom();
  const eyes = useRef<(THREE.Group | null)[]>([]);
  const body = useRef<THREE.Group>(null);
  const tmp = useMemo(() => ({ ray: new THREE.Ray(), cp: new THREE.Vector3(), inv: new THREE.Matrix4(), v: new THREE.Vector3() }), []);
  const rock = useMemo(() => {
    const g = new THREE.IcosahedronGeometry(0.5, 4);
    const p = g.attributes.position as THREE.BufferAttribute;
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const n = Math.sin(v.x * 9) * Math.sin(v.y * 7) * Math.sin(v.z * 8) * 0.06 + Math.sin(v.x * 3 + v.z * 2) * 0.05;
      v.multiplyScalar(1 + n);
      v.y *= 0.7;
      p.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    return g;
  }, []);

  useRoomFrame((_, dt) => {
    const app = useApp.getState();
    const t = runtime.time;
    const solving = app.selection?.id === selectId;
    U_.uSolve.value += ((solving ? 1 : 0) - U_.uSolve.value) * Math.min(1, dt * 1.0);
    const hover = app.hovered === selectId;
    U_.uGold.value += ((hover || solving ? 1 : 0) - U_.uGold.value) * Math.min(1, dt / 0.8);
    U_.uBreath.value = 1 + 0.035 * (1 - Math.cos((t / 4.2) * Math.PI * 2));
    if (body.current) body.current.rotation.z = Math.sin(t * 0.3) * 0.04;
    // eyes track the pointer
    if (runtime.pointerActive && body.current) {
      localRay(room, tmp.ray);
      body.current.updateWorldMatrix(true, false);
      tmp.v.setFromMatrixPosition(body.current.matrixWorld).sub(room.origin);
      tmp.ray.closestPointToPoint(tmp.v, tmp.cp);
      tmp.inv.copy(body.current.matrixWorld).invert();
      tmp.cp.add(room.origin).applyMatrix4(tmp.inv);
      for (const e of eyes.current) {
        if (!e) continue;
        const yaw = THREE.MathUtils.clamp(Math.atan2(tmp.cp.x - e.position.x, tmp.cp.z - e.position.z), -0.8, 0.8);
        e.rotation.y += (yaw - e.rotation.y) * Math.min(1, dt * 3);
      }
    }
  });

  return (
    <group position={base} rotation={[0, facing, 0]}>
      <mesh geometry={rock} position={[0, 1.22, -0.28]} scale={[1.2, 1.0, 1.05]}>
        <meshStandardMaterial color="#7a6a58" roughness={0.82} emissive="#2c2218" emissiveIntensity={0.22} />
      </mesh>
      <group ref={body} position={[0, 2.05, 0.22]}>
        <mesh geometry={c.arms} material={c.armMat} frustumCulled={false} />
        <mesh geometry={c.mantle} material={c.skinMat} position={[0, 0.08, -0.04]} scale={1.7} frustumCulled={false} />
        {[-1, 1].map((s, i) => (
          <group key={s} ref={(el) => void (eyes.current[i] = el)} position={[s * 0.16, 0.18, 0.28]}>
            <mesh>
              <sphereGeometry args={[0.07, 16, 12]} />
              <meshStandardMaterial color="#f3e2b0" roughness={0.25} emissive="#e8b978" emissiveIntensity={0.45} />
            </mesh>
            <mesh position={[0, 0, 0.05]} scale={[1, 0.35, 0.4]}>
              <sphereGeometry args={[0.028, 12, 8]} />
              <meshBasicMaterial color="#050505" />
            </mesh>
          </group>
        ))}
      </group>
      <PuzzleCube position={[0, 2.18, 0.78]} />
    </group>
  );
}
