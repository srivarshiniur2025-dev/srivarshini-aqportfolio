"use client";

import { RoundedBox, Text } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { U } from "@/lib/atmosphere";
import { patchMaterial, foggedShader, FOG_FRAG, FOG_FRAG_HEAD, FOG_VERT, FOG_VERT_HEAD } from "@/lib/materials";
import { rng } from "@/lib/random";
import { runtime, useApp } from "@/state/store";
import { darkMetalMaterial, glassMaterial, goldMaterial, ledMaterial, metalMaterial } from "../arch/glass";
import { FONTS } from "../ui/Plaque";
import { RO_TANK } from "../ui/Tank";
import { glowMaterial, screenMaterial } from "./screens";

type V3 = [number, number, number];

function useActive(id: string) {
  const v = useRef(0);
  useFrame((_, dt) => {
    const on = useApp.getState().selection?.id === id ? 1 : 0;
    v.current += (on - v.current) * Math.min(1, dt * 2.5);
  });
  return v;
}

/** Glowing filament pulses travelling along tube curves. */
function pulseMaterial(color: string, speed = 0.6) {
  return foggedShader({
    uniforms: { uColor: { value: new THREE.Color(color) }, uTime: U.uClock, uSpeed: { value: speed }, uEmissive: U.uEmissive },
    vertexShader: `varying vec2 vUv; ${FOG_VERT_HEAD} void main(){ vUv = uv; vec4 mvPosition = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mvPosition; ${FOG_VERT} }`,
    fragmentShader: `uniform vec3 uColor; uniform float uTime; uniform float uSpeed; uniform float uEmissive; varying vec2 vUv; ${FOG_FRAG_HEAD}
      void main(){ float p = fract(vUv.x * 2.0 - uTime * uSpeed); float pulse = smoothstep(0.12, 0.0, abs(p - 0.5)); 
      gl_FragColor = vec4(uColor * (0.35 + pulse * 2.5) * uEmissive, 1.0); ${FOG_FRAG} }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

/* ------------------------------------------------------------------ p01 · AI Career Copilot */
export function BrainDiorama({ id, accent }: { id: string; accent: string }) {
  const active = useActive(id);
  const group = useRef<THREE.Group>(null);
  const panels = useRef<THREE.Group>(null);
  const uActive = useMemo(() => ({ value: 0 }), []);
  const { geo, mat, screens } = useMemo(() => {
    const g = new THREE.IcosahedronGeometry(0.5, 24);
    const p = g.attributes.position as THREE.BufferAttribute;
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const fold = Math.sin(v.x * 18 + Math.sin(v.y * 9) * 2) * Math.sin(v.z * 16 + v.y * 5) * 0.025;
      const fissure = Math.exp(-Math.pow(v.x / 0.05, 2)) * 0.06 * Math.max(0, v.y + 0.2);
      v.multiplyScalar(1 + fold).multiply(new THREE.Vector3(0.9, 0.78, 1.1));
      v.y -= fissure;
      p.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    const mat = patchMaterial(new THREE.MeshStandardMaterial({ color: "#9fdcf0", roughness: 0.35, metalness: 0.2, transparent: true, opacity: 0.92 }), {
      key: "brain",
      noise: true,
      uniforms: { uAccent: { value: new THREE.Color(accent) }, uActive },
      fragmentEmissive: /* glsl */ `
        vec3 Vv = normalize(cameraPosition - vCWorld);
        float fr = pow(1.0 - abs(dot(normalize(vCNormal), Vv)), 2.0);
        float synapse = smoothstep(0.82, 1.0, snoise(vCLocal * 9.0 + vec3(0.0, uTime * 0.6, 0.0)));
        float path = smoothstep(0.04, 0.0, abs(snoise(vCLocal * 5.0 + uTime * 0.15)));
        totalEmissiveRadiance += uAccent * (fr * 1.2 + synapse * 2.2 + path * 0.8) * (0.7 + uActive * 0.8) * uEmissive;
      `,
    });
    const screens = (["bars", "radar", "check"] as const).map((k) => screenMaterial(k, accent, { additive: true }));
    return { geo: g, mat, screens };
  }, [accent]);
  useFrame(() => {
    const t = runtime.time;
    uActive.value = active.current;
    if (group.current) {
      group.current.rotation.y = t * 0.15;
      group.current.position.y = 1.9 + Math.sin(t * 0.8) * 0.06;
    }
    if (panels.current) panels.current.rotation.y = -t * 0.2;
    screens.forEach((s) => (s.uniforms.uActive.value = active.current));
  });
  return (
    <group>
      <group ref={group} position={[0, 1.9, 0]}>
        <mesh geometry={geo} material={mat} renderOrder={RO_TANK.inside} />
      </group>
      <group ref={panels} position={[0, 1.95, 0]}>
        {screens.map((m, i) => {
          const a = (i / 3) * Math.PI * 2;
          return (
            <mesh key={i} material={m} position={[Math.cos(a) * 1.05, 0.25 * Math.sin(i * 2.1), Math.sin(a) * 1.05]} rotation={[0, -a + Math.PI / 2, 0]} renderOrder={RO_TANK.inside}>
              <planeGeometry args={[0.62, 0.44]} />
            </mesh>
          );
        })}
      </group>
    </group>
  );
}

/* ------------------------------------------------------------------ p02 · Fraud Intelligence */
export function FraudDiorama({ id, accent }: { id: string; accent: string }) {
  const active = useActive(id);
  const tri = useRef<THREE.Group>(null);
  const net = useRef<THREE.Group>(null);
  const { monitor, candles, nodes, lines, triMat } = useMemo(() => {
    const r = rng(202);
    const monitor = screenMaterial("monitor", "#5DC9EA", { additive: false, alpha: 0.85 });
    const candles: { x: number; y: number; h: number; up: boolean }[] = [];
    let y = 0;
    for (let i = 0; i < 14; i++) {
      const d = r.range(-0.08, 0.08);
      candles.push({ x: -0.62 + i * 0.095, y: y + d / 2, h: Math.abs(d) + 0.03, up: d > 0 });
      y += d;
    }
    const nodes = Array.from({ length: 9 }, () => new THREE.Vector3(r.range(-0.5, 0.5), r.range(-0.3, 0.3), r.range(-0.2, 0.2)));
    const pts: number[] = [];
    nodes.forEach((a, i) =>
      nodes.forEach((b, j) => {
        if (j > i && a.distanceTo(b) < 0.55) pts.push(a.x, a.y, a.z, b.x, b.y, b.z);
      }),
    );
    const lines = new THREE.BufferGeometry();
    lines.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    const triMat = new THREE.MeshBasicMaterial({ color: "#FE4B54", transparent: true, toneMapped: false });
    return { monitor, candles, nodes, lines, triMat };
  }, []);
  const green = useMemo(() => glowMaterial("#4FE0C0", 1.2), []);
  const red = useMemo(() => glowMaterial("#FE4B54", 1.4), []);
  const nodeMat = useMemo(() => glowMaterial("#7FE6FF", 2), []);
  useFrame(() => {
    const t = runtime.time;
    monitor.uniforms.uActive.value = active.current;
    triMat.opacity = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(performance.now() / 1000 * (3 + active.current * 5)));
    if (net.current) net.current.rotation.y = Math.sin(t * 0.3) * 0.4;
    if (tri.current) tri.current.position.y = 2.15 + Math.sin(t * 1.2) * 0.03;
  });
  return (
    <group position={[0, 0, 0.55]}>
      {/* curved monitoring interface in front of the shark */}
      <mesh material={monitor} position={[0, 1.55, -0.4]} renderOrder={RO_TANK.inside + 1}>
        <cylinderGeometry args={[1.0, 1.0, 0.75, 32, 1, true, -0.65, 1.3]} />
      </mesh>
      <group position={[0, 1.35, 0.68]}>
        {candles.map((c, i) => (
          <group key={i} position={[c.x, c.y, 0]}>
            <mesh material={c.up ? green : red}>
              <boxGeometry args={[0.05, c.h, 0.02]} />
            </mesh>
            <mesh material={c.up ? green : red}>
              <boxGeometry args={[0.008, c.h + 0.06, 0.008]} />
            </mesh>
          </group>
        ))}
      </group>
      <group ref={tri} position={[0, 2.15, 0.7]}>
        {[-0.45, 0, 0.45].map((x, i) => (
          <mesh key={i} position={[x, (i % 2) * 0.08, 0]} material={triMat} renderOrder={RO_TANK.inside + 1}>
            <ringGeometry args={[0.06, 0.09, 3, 1, Math.PI / 2]} />
          </mesh>
        ))}
      </group>
      <group ref={net} position={[0, 2.55, -0.2]}>
        {nodes.map((n, i) => (
          <mesh key={i} position={n} material={nodeMat}>
            <sphereGeometry args={[0.025, 8, 6]} />
          </mesh>
        ))}
        <lineSegments geometry={lines}>
          <lineBasicMaterial color="#5DC9EA" transparent opacity={0.6} toneMapped={false} />
        </lineSegments>
      </group>
    </group>
  );
}

/* ------------------------------------------------------------------ p03 · Kinograph */
export function CinemaDiorama({ id }: { id: string }) {
  const active = useActive(id);
  const reels = useRef<(THREE.Group | null)[]>([]);
  const digit = useRef<THREE.Mesh & { text?: string; sync?: () => void }>(null);
  const curtainMat = useMemo(
    () =>
      patchMaterial(new THREE.MeshStandardMaterial({ color: "#8e1424", roughness: 0.75, side: THREE.DoubleSide }), {
        key: "curtain",
        vertexBegin: "transformed.z += sin(position.x * 38.0) * 0.025 + sin(position.x * 9.0 + uTime * 0.6) * 0.01 * (1.0 - uv.y);",
        fragmentColor: "diffuseColor.rgb *= 0.65 + 0.35 * (0.5 + 0.5 * sin(vCLocal.x * 38.0));",
      }),
    [],
  );
  const leader = useMemo(() => screenMaterial("leader", "#ffffff"), []);
  const beam = useMemo(
    () =>
      new THREE.MeshBasicMaterial({ color: "#fff2d0", transparent: true, opacity: 0.08, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    [],
  );
  const seat = useMemo(() => new THREE.MeshStandardMaterial({ color: "#a3162a", roughness: 0.6 }), []);
  const lastN = useRef(-1);
  useFrame((_, dt) => {
    const spin = (Math.PI * 2) / 6;
    reels.current.forEach((r) => {
      if (r) r.rotation.z -= dt * runtime.speed * spin * (1 + active.current * 2);
    });
    const n = 3 - (Math.floor(performance.now() / 1000) % 3);
    if (digit.current && n !== lastN.current) {
      lastN.current = n;
      digit.current.text = String(n);
      digit.current.sync?.();
    }
    leader.uniforms.uActive.value = active.current;
  });
  return (
    <group position={[0, 1.0, 0]}>
      {/* stage + screen */}
      <mesh material={darkMetalMaterial()} position={[0, 0.06, -0.55]}>
        <boxGeometry args={[1.9, 0.12, 0.6]} />
      </mesh>
      <mesh material={leader} position={[0, 0.85, -0.7]} renderOrder={RO_TANK.inside}>
        <planeGeometry args={[1.3, 0.78]} />
      </mesh>
      <Text ref={digit} font={FONTS.display} fontSize={0.38} color="#2a2420" position={[0, 0.85, -0.69]} anchorX="center" anchorY="middle" renderOrder={RO_TANK.inside + 1}>
        3
      </Text>
      <mesh material={goldMaterial()} position={[0, 0.85, -0.72]}>
        <boxGeometry args={[1.42, 0.9, 0.02]} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} material={curtainMat} position={[s * 0.82, 0.85, -0.62]}>
          <planeGeometry args={[0.42, 1.2, 24, 4]} />
        </mesh>
      ))}
      <mesh material={curtainMat} position={[0, 1.42, -0.62]}>
        <planeGeometry args={[2.0, 0.2, 32, 2]} />
      </mesh>
      {/* seats */}
      {[0, 1].map((row) =>
        [-0.45, -0.15, 0.15, 0.45].map((x) => (
          <group key={`${row}${x}`} position={[x, 0.12 + row * 0.08, 0.15 + row * 0.3]}>
            <RoundedBox args={[0.24, 0.12, 0.22]} radius={0.03} material={seat} />
            <RoundedBox args={[0.24, 0.24, 0.06]} radius={0.03} position={[0, 0.12, 0.1]} material={seat} />
          </group>
        )),
      )}
      {/* projector + beam + reels */}
      <group position={[0, 0.75, 0.85]}>
        <mesh material={darkMetalMaterial()}>
          <boxGeometry args={[0.3, 0.2, 0.32]} />
        </mesh>
        <mesh material={metalMaterial()} position={[0, 0, -0.2]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.05, 0.06, 0.1, 16]} />
        </mesh>
        <mesh material={beam} position={[0, 0.05, -0.95]} rotation={[-Math.PI / 2 + 0.06, 0, 0]} renderOrder={RO_TANK.inside + 1}>
          <coneGeometry args={[0.55, 1.5, 24, 1, true]} />
        </mesh>
        {[-0.13, 0.13].map((z, i) => (
          <group key={z} ref={(el) => void (reels.current[i] = el)} position={[0, 0.27, z]} rotation={[0, Math.PI / 2, 0]}>
            <mesh material={metalMaterial()}>
              <torusGeometry args={[0.13, 0.015, 6, 28]} />
            </mesh>
            {[0, 1, 2].map((k) => (
              <mesh key={k} material={metalMaterial()} rotation={[0, 0, (k * Math.PI) / 3]}>
                <boxGeometry args={[0.24, 0.02, 0.01]} />
              </mesh>
            ))}
          </group>
        ))}
      </group>
      {/* film ribbon swirling up */}
      <mesh position={[0, 1.6, 0]} material={leader} renderOrder={RO_TANK.inside}>
        <torusKnotGeometry args={[0.55, 0.012, 120, 3, 2, 3]} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ p04 · Aadal Archive */
export function DancerDiorama({ id }: { id: string }) {
  const active = useActive(id);
  const turn = useRef<THREE.Group>(null);
  const petals = useRef<(THREE.Group | null)[]>([]);
  const gold = useMemo(
    () =>
      patchMaterial(new THREE.MeshStandardMaterial({ color: "#E8B978", metalness: 1, roughness: 0.28 }), {
        key: "dancerGold",
        fragmentEmissive: `vec3 Vv = normalize(cameraPosition - vCWorld); totalEmissiveRadiance += vec3(1.0, 0.8, 0.5) * pow(1.0 - abs(dot(normalize(vCNormal), Vv)), 3.0) * 0.9;`,
      }),
    [],
  );
  const lotus = useMemo(() => new THREE.MeshStandardMaterial({ color: "#f6a6cf", emissive: "#EF74BF", emissiveIntensity: 0.5, roughness: 0.5, side: THREE.DoubleSide }), []);
  const stone = useMemo(() => new THREE.MeshStandardMaterial({ color: "#3a3127", roughness: 0.8, metalness: 0.2 }), []);
  useFrame((_, dt) => {
    if (turn.current) turn.current.rotation.y += dt * runtime.speed * ((Math.PI * 2) / 30);
    const open = active.current;
    petals.current.forEach((p, i) => {
      if (!p) return;
      const ring = i % 2;
      p.rotation.x = -(0.25 + ring * 0.35) - open * (0.75 + ring * 0.3);
    });
  });
  const limb = (from: V3, to: V3, r: number) => {
    const a = new THREE.Vector3(...from);
    const b = new THREE.Vector3(...to);
    const mid = a.clone().add(b).multiplyScalar(0.5);
    const len = a.distanceTo(b);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    return (
      <mesh position={mid} quaternion={q} material={gold}>
        <capsuleGeometry args={[r, len, 4, 10]} />
      </mesh>
    );
  };
  return (
    <group position={[0, 0.95, 0]}>
      {/* carved temple arch */}
      <group position={[0, 0, -0.75]}>
        {[-0.85, 0.85].map((x) => (
          <group key={x} position={[x, 0, 0]}>
            <mesh material={stone} position={[0, 0.95, 0]}>
              <cylinderGeometry args={[0.09, 0.11, 1.9, 12]} />
            </mesh>
            {[0.3, 0.9, 1.5].map((y) => (
              <mesh key={y} material={goldMaterial()} position={[0, y, 0]}>
                <torusGeometry args={[0.105, 0.02, 6, 16]} />
              </mesh>
            ))}
          </group>
        ))}
        <mesh material={stone} position={[0, 1.9, 0]}>
          <torusGeometry args={[0.85, 0.09, 10, 40, Math.PI]} />
        </mesh>
        <mesh material={goldMaterial()} position={[0, 2.85, 0]}>
          <coneGeometry args={[0.08, 0.25, 8]} />
        </mesh>
      </group>
      {/* dancer in aramandi on a slow turntable */}
      <group ref={turn} position={[0, 0.05, 0]}>
        <mesh material={goldMaterial()} position={[0, 0.03, 0]}>
          <cylinderGeometry args={[0.35, 0.38, 0.06, 32]} />
        </mesh>
        <group position={[0, 0.06, 0]} scale={1.05}>
          {limb([-0.18, 0.02, 0], [-0.24, 0.32, 0.02], 0.045)}
          {limb([0.18, 0.02, 0], [0.24, 0.32, 0.02], 0.045)}
          {limb([-0.24, 0.32, 0.02], [-0.08, 0.6, 0], 0.055)}
          {limb([0.24, 0.32, 0.02], [0.08, 0.6, 0], 0.055)}
          <mesh position={[0, 0.66, 0]} material={gold}>
            <coneGeometry args={[0.26, 0.28, 16, 1, true]} />
          </mesh>
          {limb([0, 0.7, 0], [0, 1.02, 0], 0.075)}
          <mesh position={[0, 1.17, 0]} material={gold}>
            <sphereGeometry args={[0.08, 16, 12]} />
          </mesh>
          <mesh position={[0, 1.2, -0.08]} material={gold}>
            <sphereGeometry args={[0.04, 10, 8]} />
          </mesh>
          {limb([-0.09, 0.98, 0], [-0.42, 1.02, 0.05], 0.03)}
          {limb([-0.42, 1.02, 0.05], [-0.62, 1.18, 0.08], 0.026)}
          {limb([0.09, 0.98, 0], [0.3, 0.9, 0.12], 0.03)}
          {limb([0.3, 0.9, 0.12], [0.18, 1.1, 0.24], 0.026)}
        </group>
      </group>
      {/* lotus flowers */}
      {[
        [-0.55, 0.05, 0.45],
        [0.6, 0.05, 0.35],
        [0, 0.05, 0.75],
      ].map((p, li) => (
        <group key={li} position={p as V3} scale={0.8 + li * 0.1}>
          {Array.from({ length: 10 }, (_, i) => (
            <group key={i} rotation={[0, (i / 5) * Math.PI * 2 + (i % 2) * 0.3, 0]}>
              <group ref={(el) => void (petals.current[li * 10 + i] = el)}>
                <mesh material={lotus} position={[0, 0.09, 0]} scale={[0.05, 0.12, 0.02]}>
                  <sphereGeometry args={[1, 10, 8]} />
                </mesh>
              </group>
            </group>
          ))}
          <mesh material={glowMaterial("#FDDE67", 1.5)} position={[0, 0.05, 0]}>
            <sphereGeometry args={[0.035, 10, 8]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------ p05 · CSI Desktop */
export function DesktopDiorama({ id, accent }: { id: string; accent: string }) {
  const active = useActive(id);
  const wins = useRef<(THREE.Mesh | null)[]>([]);
  const wall = useMemo(() => screenMaterial("wallpaper", accent), [accent]);
  const winMats = useMemo(() => [0, 1, 2].map((i) => screenMaterial("window", accent, { seed: i * 0.37 })), [accent]);
  const dockMat = useMemo(() => [accent, "#7FE6FF", "#AE7BF2", "#4FE0C0", "#E8B978", "#EF74BF"].map((c) => glowMaterial(c, 1.1)), [accent]);
  const dockGlass = useMemo(() => glassMaterial({ opacity: 0.25, tint: "#9fdcff" }), []);
  const base = useMemo(
    () => [
      new THREE.Vector3(-0.35, 2.05, 0.08),
      new THREE.Vector3(0.3, 1.8, 0.14),
      new THREE.Vector3(0.05, 2.3, 0.2),
    ],
    [],
  );
  useFrame(() => {
    const t = runtime.time;
    wins.current.forEach((w, i) => {
      if (!w) return;
      const drag = active.current;
      w.position.set(
        base[i].x + Math.sin(t * 0.4 + i * 2) * 0.05 + drag * Math.sin(performance.now() / 1000 * 0.8 + i * 2.1) * 0.25,
        base[i].y + Math.cos(t * 0.5 + i) * 0.04,
        base[i].z,
      );
    });
  });
  return (
    <group position={[0, 0, 0.1]}>
      <group position={[0, 2.0, -0.25]}>
        <RoundedBox args={[1.9, 1.15, 0.05]} radius={0.04} material={darkMetalMaterial()} />
        <mesh material={wall} position={[0, 0, 0.03]} renderOrder={RO_TANK.inside}>
          <planeGeometry args={[1.8, 1.05]} />
        </mesh>
      </group>
      {winMats.map((m, i) => (
        <mesh key={i} ref={(el) => void (wins.current[i] = el)} material={m} renderOrder={RO_TANK.inside + 1}>
          <planeGeometry args={[0.7, 0.46]} />
        </mesh>
      ))}
      <group position={[0, 1.38, 0.05]}>
        <RoundedBox args={[1.1, 0.16, 0.08]} radius={0.05} material={dockGlass} />
        {dockMat.map((m, i) => (
          <RoundedBox key={i} args={[0.1, 0.1, 0.04]} radius={0.02} position={[-0.42 + i * 0.17, 0.02, 0.05]} material={m} />
        ))}
      </group>
      <mesh material={metalMaterial()} position={[0, 1.15, -0.25]}>
        <cylinderGeometry args={[0.03, 0.05, 0.5, 12]} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ p06 · CSI Chapter */
export function HabitatsDiorama({ accent }: { accent: string }) {
  const domes: V3[] = [
    [-0.6, 1.05, 0.15],
    [0.6, 1.05, 0.15],
    [0, 1.05, -0.55],
  ];
  const { tubes, pulse, dome, person, desk } = useMemo(() => {
    const tubes = [
      [0, 1],
      [1, 2],
      [2, 0],
    ].map(([a, b]) => {
      const pa = new THREE.Vector3(...domes[a]).setY(1.12);
      const pb = new THREE.Vector3(...domes[b]).setY(1.12);
      const mid = pa.clone().add(pb).multiplyScalar(0.5).add(new THREE.Vector3(0, 0.25, 0));
      return new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(pa, mid, pb), 32, 0.035, 8);
    });
    return {
      tubes,
      pulse: pulseMaterial(accent, 0.5),
      dome: glassMaterial({ opacity: 0.12, tint: "#bff7ff", rim: accent, rimStrength: 0.8 }),
      person: new THREE.MeshStandardMaterial({ color: "#f0d2b0", roughness: 0.6 }),
      desk: new THREE.MeshStandardMaterial({ color: "#c9a77a", roughness: 0.5 }),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accent]);
  return (
    <group>
      <mesh position={[0, 1.0, -0.1]} material={darkMetalMaterial()}>
        <cylinderGeometry args={[1.35, 1.4, 0.08, 40]} />
      </mesh>
      {tubes.map((g, i) => (
        <mesh key={i} geometry={g} material={pulse} renderOrder={RO_TANK.inside} />
      ))}
      {domes.map((p, i) => (
        <group key={i} position={p}>
          <mesh material={dome} renderOrder={RO_TANK.inside + 1}>
            <sphereGeometry args={[0.42, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
          </mesh>
          <mesh material={ledMaterial(accent, 2.2)} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.42, 0.015, 6, 40]} />
          </mesh>
          {[-0.14, 0.14].map((x, k) => (
            <group key={k} position={[x, 0, k ? 0.08 : -0.06]} rotation={[0, k * Math.PI + i, 0]}>
              <mesh material={desk} position={[0, 0.08, 0.06]}>
                <boxGeometry args={[0.14, 0.012, 0.08]} />
              </mesh>
              <mesh material={glowMaterial(accent, 1.3)} position={[0, 0.13, 0.09]}>
                <boxGeometry args={[0.08, 0.05, 0.004]} />
              </mesh>
              <mesh material={person} position={[0, 0.08, -0.02]}>
                <capsuleGeometry args={[0.022, 0.05, 3, 8]} />
              </mesh>
              <mesh material={person} position={[0, 0.14, -0.02]}>
                <sphereGeometry args={[0.02, 8, 6]} />
              </mesh>
            </group>
          ))}
        </group>
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------ do.w1 · neural filament network */
export function NeuralFilaments({ accent, radius }: { accent: string; radius: number }) {
  const { tubes, nodes, mat, nodeMat } = useMemo(() => {
    const r = rng(311);
    const nodes = Array.from({ length: 11 }, () => {
      const a = r.range(0, Math.PI * 2);
      const d = Math.sqrt(r.next()) * (radius - 0.3);
      return new THREE.Vector3(Math.cos(a) * d, r.range(1.5, 5.4), Math.sin(a) * d);
    });
    const tubes: THREE.BufferGeometry[] = [];
    nodes.forEach((a, i) =>
      nodes.forEach((b, j) => {
        if (j <= i || a.distanceTo(b) > 1.9) return;
        const mid = a.clone().add(b).multiplyScalar(0.5).add(new THREE.Vector3(r.range(-0.3, 0.3), r.range(-0.2, 0.2), r.range(-0.3, 0.3)));
        tubes.push(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, mid, b), 24, 0.008, 4));
      }),
    );
    return { tubes, nodes, mat: pulseMaterial(accent, 0.35), nodeMat: glowMaterial(accent, 2.5) };
  }, [accent, radius]);
  return (
    <group>
      {tubes.map((g, i) => (
        <mesh key={i} geometry={g} material={mat} renderOrder={RO_TANK.inside} />
      ))}
      {nodes.map((n, i) => (
        <mesh key={i} position={n} material={nodeMat}>
          <sphereGeometry args={[0.03, 8, 6]} />
        </mesh>
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------ do.w2 · multi-tier station */
export function Station({ accent }: { accent: string }) {
  const pipe = useMemo(() => pulseMaterial(accent, 0.4), [accent]);
  const win = useMemo(() => glowMaterial("#FFD9A0", 1.6), []);
  const domeGlass = useMemo(() => glassMaterial({ opacity: 0.12, rim: accent, rimStrength: 0.8 }), [accent]);
  const pipes = useMemo(() => {
    const pts: [V3, V3][] = [
      [
        [-0.45, 1.45, 0],
        [0.3, 2.5, 0.1],
      ],
      [
        [0.3, 2.5, 0.1],
        [-0.2, 3.6, -0.1],
      ],
      [
        [0.5, 1.45, 0.2],
        [0.3, 2.5, 0.1],
      ],
    ];
    return pts.map(([a, b]) => {
      const va = new THREE.Vector3(...a);
      const vb = new THREE.Vector3(...b);
      const mid = va.clone().lerp(vb, 0.5).add(new THREE.Vector3(0.3, 0, 0.2));
      return new THREE.TubeGeometry(new THREE.CatmullRomCurve3([va, mid, vb]), 32, 0.03, 8);
    });
  }, []);
  const module = (p: V3, r: number, len: number, rot = 0) => (
    <group position={p} rotation={[0, rot, 0]}>
      <mesh material={metalMaterial()} rotation={[0, 0, Math.PI / 2]}>
        <capsuleGeometry args={[r, len, 6, 16]} />
      </mesh>
      {Array.from({ length: 4 }, (_, i) => (
        <mesh key={i} material={win} position={[-len / 2 + (i + 0.5) * (len / 4), 0, r * 0.98]}>
          <circleGeometry args={[r * 0.28, 12]} />
        </mesh>
      ))}
    </group>
  );
  return (
    <group>
      <mesh material={darkMetalMaterial()} position={[0, 1.05, 0]}>
        <cylinderGeometry args={[0.9, 1.0, 0.1, 32]} />
      </mesh>
      {module([-0.1, 1.45, 0], 0.18, 0.8)}
      {module([0.2, 2.5, 0.05], 0.16, 0.6, 0.8)}
      {module([-0.15, 3.6, -0.05], 0.14, 0.5, -0.5)}
      <mesh material={domeGlass} position={[-0.15, 3.75, -0.05]} renderOrder={RO_TANK.inside + 1}>
        <sphereGeometry args={[0.2, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
      </mesh>
      {[1.05, 2.0, 3.1].map((y, i) => (
        <mesh key={i} material={metalMaterial()} position={[0.55 - i * 0.2, y + 0.25, -0.3]}>
          <cylinderGeometry args={[0.025, 0.025, 0.9, 8]} />
        </mesh>
      ))}
      {pipes.map((g, i) => (
        <mesh key={i} geometry={g} material={pipe} renderOrder={RO_TANK.inside} />
      ))}
    </group>
  );
}
