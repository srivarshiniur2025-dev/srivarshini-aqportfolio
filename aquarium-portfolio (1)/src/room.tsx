'use client';
import { MeshReflectorMaterial } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { Betta, DeepSharks, Fish, Jelly, Mantas, Octopus, TankShark, Turtles, Whale } from './creatures';
import { byId, content, materials, nav, tanks } from './data';
import { Caustics, GodRays, Particles, WaterSurface } from './env';
import { live, useStore } from './store';
import { textTexture } from './text';

const DEG = Math.PI / 180;
const rot = (r: number[]) => r.map((x) => x * DEG) as [number, number, number];
const V = (a: number[]) => new THREE.Vector3(...(a as [number, number, number]));
const rand = (i: number, k = 1) => (Math.abs(Math.sin(i * 127.1 + k * 311.7) * 43758.5453) % 1);

export function scrollTo(p: number) {
  window.scrollTo({ top: p * (document.documentElement.scrollHeight - window.innerHeight), behavior: useStore.getState().reduced ? 'auto' : 'smooth' });
}
export function activate(ref: string) {
  const s = useStore.getState();
  if (ref.endsWith('primaryCta')) scrollTo(nav[1].scrollTo);
  else if (ref.endsWith('secondaryCta')) scrollTo(nav[5].scrollTo);
  else if (ref.startsWith('link.')) { const l = byId[ref]; if (l.url) window.open(l.url, '_blank', 'noopener'); else s.set({ selected: ref }); }
  else if (/^(do|tech|exhibit)\./.test(ref)) s.set({ selected: ref });
}
const clickable = (ref: string) => /Cta$|^(link|do|tech|exhibit)\./.test(ref);
const pointer = (ref: string) => clickable(ref) ? {
  onClick: (e: any) => { e.stopPropagation(); activate(ref); },
  onPointerOver: (e: any) => { e.stopPropagation(); document.body.style.cursor = 'pointer'; },
  onPointerOut: () => { document.body.style.cursor = ''; },
} : {};

const metal = new THREE.MeshStandardMaterial({ color: '#6d7f8d', metalness: 0.85, roughness: 0.3, emissive: '#06131d' });
const gold = new THREE.MeshStandardMaterial({ color: '#E8B978', metalness: 0.8, roughness: 0.3, emissive: '#4a2f10' });
const led = new THREE.MeshBasicMaterial({ color: '#FFD9A0', toneMapped: false });
const dark = new THREE.MeshStandardMaterial({ color: '#16364d', roughness: 0.6, metalness: 0.2 });
const glass = new THREE.MeshPhysicalMaterial({ color: materials['material.glass'].color, transparent: true, opacity: 0.09, roughness: 0.05, metalness: 0, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false });

function Ring({ r, y, t = 0.035, mat = led }: { r: number; y: number; t?: number; mat?: THREE.Material }) {
  return <mesh position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]} material={mat}><torusGeometry args={[r, t, 8, 64]} /></mesh>;
}

function Plaque({ o }: { o: any }) {
  const [w, h] = o.geometry.sizeM;
  const tex = useMemo(() => textTexture(o.contentRef, w, h), [o.contentRef, w, h]);
  useEffect(() => () => tex.dispose(), [tex]);
  const ref = useRef<THREE.Group>(null!); const hover = useRef(false);
  useFrame((_, d) => { ref.current.position.y = THREE.MathUtils.damp(ref.current.position.y, o.position[1] + (hover.current ? 0.12 : 0), 10, d); });
  const p: any = pointer(o.contentRef);
  return (
    <group ref={ref} position={o.position} rotation={rot(o.rotationDeg)} {...p}
      onPointerOver={(e) => { if (clickable(o.contentRef)) { hover.current = true; p.onPointerOver(e); } }} onPointerOut={() => { hover.current = false; document.body.style.cursor = ''; }}>
      <mesh renderOrder={10}><planeGeometry args={[w, h]} /><meshBasicMaterial map={tex} transparent depthWrite={false} toneMapped={false} fog={false} /></mesh>
    </group>
  );
}

/** Cylinder tank plus whatever lives in it; pops forward when selected. */
function Tank({ o, scene, children }: { o: any; scene: any; children?: React.ReactNode }) {
  const t = tanks[o.tankId], r = t.innerRadiusM, h = t.heightM, ref = o.contentRef;
  const g = useRef<THREE.Group>(null!);
  const accent = useMemo(() => new THREE.MeshBasicMaterial({ color: o.accent, toneMapped: false }), [o.accent]);
  useFrame((_, d) => {
    const on = useStore.getState().selected === ref && ref.startsWith('exhibit.');
    const k = g.current.userData.k = THREE.MathUtils.damp(g.current.userData.k ?? 0, on ? 1 : 0, 3.5, d);
    g.current.position.z = o.position[2] + k * 2; g.current.scale.setScalar(1 + 0.15 * k);
  });
  return (
    <group ref={g} position={o.position} {...pointer(ref)}>
      <mesh position={[0, h / 2, 0]} material={glass}><cylinderGeometry args={[r + 0.08, r + 0.08, h, 48, 1, true]} /></mesh>
      <mesh position={[0, h / 2, 0]} raycast={() => null}><cylinderGeometry args={[r, r, h - 0.1, 48, 1, true]} /><meshBasicMaterial color={o.accent} transparent opacity={0.07} side={THREE.BackSide} depthWrite={false} blending={THREE.AdditiveBlending} /></mesh>
      {[-0.55, 0.62].map((a) => <mesh key={a} position={[Math.sin(a) * (r + 0.09), h / 2, Math.cos(a) * (r + 0.09)]} rotation={[0, a, 0]} raycast={() => null}><planeGeometry args={[0.07, h - 0.4]} /><meshBasicMaterial color="#dff6ff" transparent opacity={0.18} depthWrite={false} /></mesh>)}
      <mesh position={[0, 0.3, 0]} material={metal}><cylinderGeometry args={[r + 0.25, r + 0.35, 0.6, 48]} /></mesh>
      <mesh position={[0, h + 0.2, 0]} material={metal}><cylinderGeometry args={[r + 0.2, r + 0.2, 0.4, 48]} /></mesh>
      <Ring r={r + 0.3} y={0.45} /><Ring r={r + 0.1} y={0.62} mat={accent} /><Ring r={r + 0.1} y={h} mat={accent} /><Ring r={r + 0.22} y={h + 0.35} />
      {children}
    </group>
  );
}

/** Procedural stand-ins for the pending exhibit models, centred on the tank axis. */
function Diorama({ o }: { o: any }) {
  const id = o.id.split('.').pop() as string;
  const g = useRef<THREE.Group>(null!);
  const brain = useMemo(() => {
    const g = new THREE.IcosahedronGeometry(1, 5), p = g.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); v.multiplyScalar(1 + 0.13 * Math.sin(v.x * 9 + Math.sin(v.y * 7)) * Math.sin(v.y * 8 + v.z * 6)); if (v.y < -0.45) v.y = -0.45 + (v.y + 0.45) * 0.35; p.setXYZ(i, v.x, v.y, v.z); }
    return g;
  }, []);
  useFrame((_, d) => {
    const dt = Math.min(d, 0.05) * live.speed; if (!g.current) return;
    if (id === 'puzzleCube' || id === 'brain') g.current.rotation.y += dt * 0.26;
    if (id === 'dancer') g.current.rotation.y += dt * 0.21;
    if (id === 'filmReels') g.current.children.forEach((c) => { c.rotation.z += dt * (useStore.getState().selected === 'exhibit.p03' ? 3 : 1); });
  });
  const glow = (c: string, op = 0.8) => <meshBasicMaterial color={c} transparent opacity={op} depthWrite={false} toneMapped={false} />;
  const B = (p: number[], s: number[], m: React.ReactNode, key?: any, r: number[] = [0, 0, 0]) => <mesh key={key} position={p as any} rotation={r as any}><boxGeometry args={s as any} />{m}</mesh>;
  let body: React.ReactNode = null;
  if (id === 'brain') body = <group position={[0, 1.3, 0]}>{[-0.43, 0.43].map((x) => <group key={x} position={[x, 0, 0]} scale={[0.6, 0.9, 1.15]}><mesh geometry={brain}><meshBasicMaterial color="#8fd8ff" wireframe transparent opacity={0.55} /></mesh><points geometry={brain}><pointsMaterial color="#c99bff" size={0.035} /></points></group>)}</group>;
  if (id === 'cinema') body = <group>{B([0, 1.7, -0.4], [1.5, 0.95, 0.05], glow('#cfe6f5', 0.85))}{[-1.15, -0.95, 0.95, 1.15].map((x, i) => <mesh key={i} position={[x, 1.6, -0.6]}><cylinderGeometry args={[0.14, 0.18, 2.8, 10]} /><meshStandardMaterial color="#8c1526" emissive="#2a0208" /></mesh>)}{[0, 1, 2].map((r) => [-0.8, -0.4, 0, 0.4, 0.8].map((x) => B([x, 0.05 + r * 0.02, 0.2 + r * 0.3], [0.28, 0.3, 0.12], <meshStandardMaterial color="#b01e30" />, `${r}${x}`)))}</group>;
  if (id === 'filmReels') body = <group>{[-0.35, 0.3].map((x) => <group key={x} position={[x, 2.7, 0.1]}><mesh material={gold}><torusGeometry args={[0.3, 0.05, 8, 32]} /></mesh>{[0, 1, 2].map((i) => <mesh key={i} material={gold} rotation={[0, 0, (i * Math.PI) / 3]}><boxGeometry args={[0.6, 0.04, 0.04]} /></mesh>)}</group>)}</group>;
  if (id === 'dancer') body = <group>
    <mesh position={[0, 0.1, 0]} material={gold}><cylinderGeometry args={[0.5, 0.65, 0.3, 24]} /></mesh>
    <mesh position={[0, 0.95, 0]} material={gold}><coneGeometry args={[0.38, 0.9, 20]} /></mesh>
    <mesh position={[0, 1.6, 0]} material={gold}><capsuleGeometry args={[0.13, 0.35, 6, 12]} /></mesh>
    <mesh position={[0, 2.05, 0]} material={gold}><sphereGeometry args={[0.15, 16, 12]} /></mesh>
    {[1, -1].map((s) => <group key={s}><mesh position={[s * 0.38, 1.75, 0]} rotation={[0, 0, s * 1.2]} material={gold}><capsuleGeometry args={[0.045, 0.55, 4, 8]} /></mesh><mesh position={[s * 0.68, 2.02, 0]} rotation={[0, 0, -s * 0.35]} material={gold}><capsuleGeometry args={[0.04, 0.38, 4, 8]} /></mesh></group>)}
    <mesh position={[0, 1.75, -0.35]} material={gold}><torusGeometry args={[1.05, 0.06, 8, 48, Math.PI]} /></mesh>
    {[-1.05, 1.05].map((x) => <mesh key={x} position={[x, 0.85, -0.35]} material={gold}><cylinderGeometry args={[0.08, 0.1, 1.8, 10]} /></mesh>)}
  </group>;
  if (id === 'desktop') body = <group position={[0, 1.6, 0]}>{B([0, 0, 0], [1.8, 1.1, 0.05], glow('#1b6fb0', 0.75))}{B([0, -0.42, 0.05], [1.3, 0.14, 0.02], glow('#bfe9ff', 0.6))}{[[-0.75, 0.75], [0.7, 0.65], [0.85, -0.35], [-0.6, -0.8]].map(([x, y], i) => B([x, y, 0.3], [0.65, 0.42, 0.02], glow('#7FE6FF', 0.35), i))}</group>;
  if (id === 'habitats') body = <group>{[[-0.6, 0.6, 0], [0.55, 1.6, -0.2], [-0.35, 2.7, -0.1]].map(([x, y, z], i) => <group key={i} position={[x, y, z]}><mesh><sphereGeometry args={[0.55, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />{glow('#4FE0C0', 0.35)}</mesh><mesh material={metal}><cylinderGeometry args={[0.6, 0.5, 0.18, 24]} /></mesh>{[-0.2, 0, 0.22].map((a) => B([a, 0.18, 0.1], [0.08, 0.16, 0.05], glow('#FFD9A0'), a))}</group>)}{[[0, 1.1, 0.6], [0.1, 2.2, -0.65]].map(([x, y, a], i) => <mesh key={i} position={[x, y, -0.15]} rotation={[0, 0, a * (i ? -1.3 : -1.6)]}><cylinderGeometry args={[0.09, 0.09, 1.4, 10]} />{glow('#4FE0C0', 0.5)}</mesh>)}</group>;
  if (id === 'station') return <group position={o.position} scale={0.62}>{[[-0.5, 0.8], [0.6, 2.4], [-0.3, 4], [0.45, 5.4]].map(([x, y], i) => <group key={i} position={[x, y, 0]}><mesh material={metal}><cylinderGeometry args={[0.85, 0.85, 0.14, 32]} /></mesh><mesh position={[0, 0.35, 0]}><cylinderGeometry args={[0.65, 0.65, 0.5, 32]} />{glow('#ffcd8a', 0.55)}</mesh><mesh position={[0, 0.66, 0]} material={metal}><cylinderGeometry args={[0.75, 0.75, 0.12, 32]} /></mesh></group>)}<mesh position={[0, 2.8, -0.3]} material={metal}><cylinderGeometry args={[0.14, 0.14, 5.6, 12]} /></mesh></group>;
  if (id === 'puzzleCube') return <group position={o.position}><group ref={g} rotation={[0.4, 0, 0.3]}>{[-1, 0, 1].map((x) => [-1, 0, 1].map((y) => [-1, 0, 1].map((z) => <mesh key={`${x}${y}${z}`} position={[x * 0.21, y * 0.21, z * 0.21]} material={gold}><boxGeometry args={[0.19, 0.19, 0.19]} /></mesh>)))}</group></group>;
  return <group ref={g} position={[o.position[0], 0.6, o.position[2]]} scale={id === 'filmReels' || id === 'cinema' ? 0.9 : 1}>{body}</group>;
}

function Coral({ at, scale, color, seed }: { at: number[]; scale: number | number[]; color: string; seed: number }) {
  const g = useRef<THREE.Group>(null!);
  const geo = useMemo(() => {
    const parts: THREE.BufferGeometry[] = [];
    const grow = (from: THREE.Vector3, dir: THREE.Vector3, len: number, r: number, depth: number, k: number) => {
      const to = from.clone().addScaledVector(dir, len);
      parts.push(new THREE.TubeGeometry(new THREE.LineCurve3(from, to), 1, r, 6));
      const tip = new THREE.SphereGeometry(r * 1.25, 6, 5); tip.translate(to.x, to.y, to.z); parts.push(tip);
      if (depth) for (let i = 0; i < 3; i++) grow(to, dir.clone().add(V([rand(k + i, 2) - 0.5, rand(k + i, 3) * 0.5, rand(k + i, 4) - 0.5]).multiplyScalar(2.1)).normalize(), len * 0.78, r * 0.74, depth - 1, k * 3 + i + 1);
    };
    grow(new THREE.Vector3(), new THREE.Vector3(0, 1, 0), 0.45, 0.11, 3, seed + 1);
    return parts;
  }, [seed]);
  useFrame(() => { g.current.rotation.z = Math.sin(live.time * 0.9 + seed) * 0.04; });
  return <group ref={g} position={at as any} scale={scale as any}>{geo.map((p, i) => <mesh key={i} geometry={p}><meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.32} roughness={0.7} /></mesh>)}</group>;
}
const CORALS = ['#ef74bf', '#ae7bf2', '#ff8a5b', '#e0566f', '#4fe0c0'];
function Reef() {
  return <group>
    {Array.from({ length: 26 }, (_, i) => { const side = i % 2 ? 1 : -1, x = side * (9 + rand(i) * 20); return <Coral key={i} seed={i} at={[x, -2.6 + rand(i, 5), -13 - rand(i, 6) * 10]} scale={1 + rand(i, 7) * 1.6} color={CORALS[i % 5]} />; })}
    {Array.from({ length: 44 }, (_, i) => <mesh key={i} position={[-40 + i * 1.85, -3.6 + rand(i, 8), -14 - rand(i, 9) * 14]} rotation={[rand(i), rand(i, 2), 0]} scale={[1 + rand(i, 3) * 2, 0.8 + rand(i, 4) * 1.6, 1 + rand(i, 5)]}><dodecahedronGeometry args={[1, 1]} /><meshStandardMaterial color="#12293a" roughness={0.95} flatShading /></mesh>)}
  </group>;
}

function Sofa({ o }: { o: any }) {
  return <group position={o.position} rotation={rot(o.rotationDeg)}>
    <mesh position={[0, 0.45, 0]} material={dark}><cylinderGeometry args={[1.9, 1.8, 0.6, 40]} /></mesh>
    <mesh position={[0, 1, 0]} material={dark}><cylinderGeometry args={[1.85, 1.85, 0.8, 40, 1, true, Math.PI * 0.55, Math.PI * 0.9]} /></mesh>
    <Ring r={1.88} y={0.14} />
  </group>;
}

function Obj({ o, scene }: { o: any; scene: any }) {
  const tier = useStore((s) => s.tier);
  const name = o.id.split('.').pop() as string;
  switch (o.type) {
    case 'floor': return <mesh position={o.position} rotation={rot(o.rotationDeg)}><planeGeometry args={o.geometry.sizeM} />{tier === 'desktop'
      ? <MeshReflectorMaterial color="#0b2c42" roughness={0.6} metalness={0.5} mirror={0.6} mixStrength={3} mixBlur={0.8} blur={[300, 80]} resolution={512} />
      : <meshStandardMaterial color="#06202F" roughness={0.3} metalness={0.6} />}</mesh>;
    case 'curvedGlass': return <group name="window" position={[0, 4.7, 19.7]}>
      <mesh material={glass} raycast={() => null}><cylinderGeometry args={[30, 30, 9.4, 64, 1, true, Math.PI - 28 * DEG, 56 * DEG]} /></mesh>
      {[-4.7, 4.7].map((y) => <mesh key={y} position={[0, y, 0]} rotation={[Math.PI / 2, 0, -Math.PI / 2 - 28 * DEG]} material={metal}><torusGeometry args={[30, 0.14, 8, 80, 56 * DEG]} /></mesh>)}
    </group>;
    case 'architecture': return <group>{[-13.6, -8.6, 8.6, 13.6].map((x) => { const z = 19.7 - Math.sqrt(900 - x * x); return <group key={x} position={[x, 4.7, z]}><mesh material={metal}><cylinderGeometry args={[0.18, 0.18, 9.4, 12]} /></mesh><mesh position={[x > 0 ? -0.22 : 0.22, 0, 0.1]} material={led}><boxGeometry args={[0.03, 8.6, 0.03]} /></mesh></group>; })}
      {[-14, 14].map((x) => [-4, 2, 8].map((z) => <group key={`${x}${z}`} position={[x, 0, z]}><mesh position={[0, 4.7, 0]} material={metal}><cylinderGeometry args={[0.35, 0.45, 9.4, 16]} /></mesh><mesh position={[x > 0 ? -0.42 : 0.42, 3, 0]} material={led}><boxGeometry args={[0.04, 1.6, 0.1]} /></mesh></group>))}</group>;
    case 'glassDome': return <group position={[0, 9.4, 2]}>{[6, 10.5, 15].map((r) => <mesh key={r} rotation={[Math.PI / 2, 0, 0]} position={[0, (15 - r) * 0.23, 0]} material={metal}><torusGeometry args={[r, 0.12, 8, 80]} /></mesh>)}<Ring r={14.8} y={-0.15} t={0.05} /></group>;
    case 'lightStrip': return <group>{[1, -1].map((s) => <mesh key={s} material={led}><tubeGeometry args={[new THREE.CatmullRomCurve3(o.geometry.points.map((p: number[]) => V([p[0] * s + s * 2.5, 0.03, p[2]]))), 64, 0.025, 6]} /></mesh>)}</group>;
    case 'waterSurface': return <WaterSurface />;
    case 'coralCluster': return <Reef />;
    case 'plaque': return <Plaque o={o} />;
    case 'sdfText3D': return <Title o={o} />;
    case 'pedestal': return <group position={o.position}><mesh material={metal}><cylinderGeometry args={[1.1, 1.25, 0.4, 40]} /></mesh><Ring r={1.18} y={0} /><Ring r={1.05} y={0.21} /></group>;
    case 'heroCoral': { const n = Number(name.replace('coral', '')) - 1; return <Coral at={o.position} scale={[1.9, 1.5, 1.9]} color={['#ff8a2a', '#b45cf0', '#3fe0e8', '#ee3f78', '#ffd530'][n]} seed={n + 3} />; }
    case 'foreground': return <group>{[-1, 1].map((s) => Array.from({ length: 5 }, (_, i) => <Coral key={`${s}${i}`} seed={i + 40 + s} at={[s * (11 + rand(i, s + 3) * 2), -0.1, 3 + i * 1.5]} scale={0.7 + rand(i) * 0.7} color={CORALS[(i + (s > 0 ? 2 : 0)) % 5]} />))}</group>;
    case 'furniture': return <Sofa o={o} />;
    case 'console': return <group position={o.position} rotation={rot(o.rotationDeg)}>
      <mesh position={[0, 0.4, 0]} material={metal}><cylinderGeometry args={[0.14, 0.24, 0.8, 16]} /></mesh>
      <mesh position={[0, 0.95, 0]} rotation={[-0.7, 0, 0]} material={dark}><boxGeometry args={[0.85, 0.55, 0.08]} /></mesh>
      <mesh position={[0, 0.98, 0.04]} rotation={[-0.7, 0, 0]}><planeGeometry args={[0.7, 0.42]} /><meshBasicMaterial color="#1f86b8" /></mesh>
    </group>;
    case 'diorama': return <Diorama o={o} />;
    case 'floorMedallion': return <group>
      <mesh position={[0, 0.03, 5]} rotation={[-Math.PI / 2, 0, 0]} material={gold}><ringGeometry args={[3, 3.12, 64]} /></mesh>
      <mesh position={[0, 0.05, 5]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[5.8, 3.4]} /><MedallionText /></mesh>
    </group>;
    default: return null;
  }
}
function MedallionText() { const tex = useMemo(() => textTexture('portfolioContent.projects', 5.8, 3.4), []); return <meshBasicMaterial map={tex} transparent depthWrite={false} toneMapped={false} />; }
function Title({ o }: { o: any }) {
  const tex = useMemo(() => textTexture('portfolioContent.hero', 14, 6), []);
  const ref = useRef<THREE.Mesh>(null!); const k = useRef(0);
  useFrame((_, d) => {
    if (useStore.getState().ready) k.current = Math.min(1, k.current + d / 1.8);
    const e = 1 - (1 - k.current) ** 3;
    ref.current.position.set(0, o.position[1] + 0.2 - 0.6 * (1 - e), o.position[2] - 2 * (1 - e));
    (ref.current.material as THREE.MeshBasicMaterial).opacity = e;
  });
  return <mesh ref={ref} renderOrder={9}><planeGeometry args={[14, 6]} /><meshBasicMaterial map={tex} transparent depthWrite={false} toneMapped={false} fog={false} /></mesh>;
}

const TECH_COLORS = content.technologyStack.categories.map((c: any) => c.accent);
export function Room({ scene }: { scene: any }) {
  const tier = useStore((s) => s.tier);
  const key = scene.id.split('.')[1];
  const has = (s: string) => scene.speciesIds.includes('species.' + s);
  const tankObjs = scene.objects.filter((o: any) => o.type === 'cylinderTank');
  return (
    <group position={scene.worldOrigin}>
      {scene.objects.filter((o: any) => o.type !== 'cylinderTank' && o.type !== 'heroCreature').map((o: any) => <Obj key={o.id} o={o} scene={scene} />)}
      {tankObjs.map((o: any, i: number) => (
        <Tank key={o.id} o={o} scene={scene}>
          {key === 'tech' && <>
            <Jelly home={[0, 4.6, 0]} size={0.78} color={TECH_COLORS[i]} phase={i / 6} select={o.contentRef} drift={0.18} />
            {[0, 1, 2].map((j) => <Jelly key={j} home={[Math.sin(j * 2.3) * 0.65, 1.4 + j * 0.8, -0.4]} size={0.22} color={TECH_COLORS[i]} phase={rand(i * 3 + j)} drift={0.18} />)}
          </>}
          {o.tankId === 'tank.w1' && <>{[[0, 4.3, 0.85], [-0.6, 2.4, 0.35], [0.6, 2.9, 0.28], [0.3, 1.7, 0.2], [-0.4, 5.4, 0.22]].map(([x, y, s], j) => <Jelly key={j} home={[x, y, 0]} size={s} color="#5DC9EA" phase={j / 5} select="do.w1" drift={0.15} />)}</>}
          {o.tankId === 'tank.w3' && <Betta id="do.w3" />}
          {o.tankId === 'tank.w4' && <Octopus />}
          {o.tankId === 'tank.p02' && <TankShark id="exhibit.p02" />}
        </Tank>
      ))}
      {key === 'projects' && <FraudLight />}
      {/* open ocean life */}
      <Caustics />
      <GodRays />
      <Particles id="particle.marineSnow" />
      <Particles id="particle.bubbles" />
      {has('humpback') && <Whale />}
      {has('shark') && <DeepSharks />}
      {has('manta') && <Mantas />}
      {has('turtle') && <Turtles />}
      {has('tropical') && <Fish origin={scene.worldOrigin} count={tier === 'mobile' ? 70 : tier === 'tablet' ? 130 : 220} />}
      {has('jellyfish') && Array.from({ length: 8 }, (_, i) => <Jelly key={i} home={[(i % 2 ? 1 : -1) * (10 + rand(i) * 14), 1 + rand(i, 2) * 10, -14 - rand(i, 3) * 12]} size={0.5 + rand(i, 4) * 0.8} color={i % 2 ? '#8fb8ff' : '#AE7BF2'} phase={rand(i, 5)} drift={0.7} />)}
    </group>
  );
}
function FraudLight() {
  const l = useRef<THREE.PointLight>(null!); const t = useRef(0); const o = tanks['tank.p02'].basePosition;
  useFrame((_, d) => {
    const on = useStore.getState().selected === 'exhibit.p02'; t.current = on ? t.current + d : 0;
    l.current.intensity = !on ? 6 : useStore.getState().reduced ? 30 : 30 + 90 * Math.max(0, Math.sin(Math.min(Math.PI, (t.current / 1.4) * Math.PI)));
  });
  return <pointLight ref={l} position={[o[0], 3, o[2] + 2.4]} color="#FE4B54" distance={12} />;
}
