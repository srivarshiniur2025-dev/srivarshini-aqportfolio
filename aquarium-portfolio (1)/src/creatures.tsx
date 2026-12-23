'use client';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { paths, shaders, species } from './data';
import { bettaGeometry, fishGeometry, mantaGeometry, sharkGeometry, swimMaterial, whaleGeometry } from './geo';
import { live, useStore } from './store';

const V = (a: number[]) => new THREE.Vector3(...(a as [number, number, number]));
export const curveOf = (id: string) => new THREE.CatmullRomCurve3(paths[id].points.map(V), paths[id].closed, 'centripetal');
const rnd = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const step = (d: number) => Math.min(d, 0.05) * live.speed;

/** A creature following a closed spline with a swim shader. */
function Cruiser({ geometry, kind, amp, k, length, freq, path, phase = 0, scale = 1, bank = 0.2, glow = '#0a3a55' }: any) {
  const ref = useRef<THREE.Group>(null!);
  const curve = useMemo(() => curveOf(path), [path]);
  const geo = useMemo<THREE.BufferGeometry>(() => geometry(), [geometry]);
  const swim = useMemo(() => swimMaterial(kind, amp, k, length, { emissive: glow, emissiveIntensity: 0.45 }), [kind, amp, k, length, glow]);
  const st = useRef({ u: phase, t: 0, roll: 0, prev: new THREE.Vector3() });
  useFrame((_, d) => {
    const dt = step(d), s = st.current;
    s.t += dt; s.u = (s.u + (dt / paths[path].cycleSec) * (1 + 0.12 * Math.sin(s.t * 0.21))) % 1;
    swim.uniforms.uTime.value = s.t; swim.uniforms.uFreq.value = freq;
    const p = curve.getPointAt(s.u), tan = curve.getTangentAt(s.u), ahead = curve.getTangentAt((s.u + 0.01) % 1);
    ref.current.position.copy(p); ref.current.lookAt(p.clone().add(tan));
    s.roll += (THREE.MathUtils.clamp((tan.x * ahead.z - tan.z * ahead.x) * 8, -bank, bank) - s.roll) * Math.min(1, dt);
    ref.current.rotateZ(s.roll);
  });
  return <group ref={ref} scale={scale}><mesh geometry={geo} material={swim.material} frustumCulled={false} /></group>;
}

export const Whale = () => <Cruiser geometry={whaleGeometry} kind="vertical" amp={1.0} k={0.45} length={14} freq={(2 * Math.PI) / 7} path="path.whale.grand" phase={0.3} bank={0.21} />;
export const DeepSharks = () => <>{[0, 0.37, 0.7].map((p, i) => <Cruiser key={i} geometry={sharkGeometry} kind="lateral" amp={0.16} k={2} length={2.2} freq={3.5} path="path.shark.deep" phase={p} scale={[1.1, 0.9, 1][i] * 1.3} />)}</>;
export const Mantas = () => <>{[0, 0.5].map((p) => <Cruiser key={p} geometry={mantaGeometry} kind="wing" amp={0.9} k={1} length={4.5} freq={(2 * Math.PI) / 5.5} path="path.manta.overhead" phase={p} bank={0.38} />)}</>;

/** The fraud exhibit shark, patrolling inside its tank. */
export function TankShark({ id }: { id: string }) {
  const ref = useRef<THREE.Group>(null!);
  const geo = useMemo(sharkGeometry, []);
  const swim = useMemo(() => swimMaterial('lateral', 0.16, 2, 2.2, { emissive: '#22000a' }), []);
  const patrol = useMemo(() => curveOf('path.shark.patrol'), []), pass = useMemo(() => curveOf('path.shark.fraudPass'), []);
  const st = useRef({ u: 0, t: 0, pass: -1, was: false });
  useFrame((_, d) => {
    const dt = step(d), s = st.current, active = useStore.getState().selected === id;
    if (active && !s.was) s.pass = -0.6; s.was = active; s.t += dt;
    let curve = patrol;
    if (active && s.pass < 6) { s.pass += dt; curve = pass; } else s.u = (s.u + dt / 26) % 1;
    const u = curve === pass ? THREE.MathUtils.clamp(s.pass / 6, 0, 0.99) : s.u;
    const p = curve.getPointAt(u);
    ref.current.position.lerp(p, Math.min(1, dt * 4)); ref.current.lookAt(ref.current.parent!.localToWorld(ref.current.position.clone().add(curve.getTangentAt(u))));
    swim.uniforms.uTime.value = s.t; swim.uniforms.uFreq.value = active ? 4.4 : 3.5;
  });
  return <group ref={ref} position={[-0.8, 2.4, 0]} scale={0.55}><mesh geometry={geo} material={swim.material} /></group>;
}

export function Betta({ id }: { id: string }) {
  const ref = useRef<THREE.Group>(null!);
  const geo = useMemo(bettaGeometry, []);
  const swim = useMemo(() => swimMaterial('flow', 0.16, 4, 1, { emissive: '#7a2a80', emissiveIntensity: 0.55, transparent: true, opacity: 0.93 }), []);
  const t = useRef(0);
  useFrame((_, d) => {
    t.current += step(d); const s = t.current, sel = useStore.getState().selected === id;
    swim.uniforms.uTime.value = s; swim.uniforms.uFreq.value = 2.8;
    ref.current.position.set(Math.sin(s * 0.23) * 0.25, 3 + Math.sin(s * 0.5) * 0.25, Math.cos(s * 0.31) * 0.2);
    ref.current.rotation.y = -Math.PI / 2 + Math.sin(s * 0.19) * 0.45 + live.pointer.x * 0.35;
    ref.current.scale.setScalar(THREE.MathUtils.lerp(ref.current.scale.x, sel ? 1.25 : 1.05, 0.08));
  });
  return <group ref={ref}><mesh geometry={geo} material={swim.material} /></group>;
}

export function Octopus() {
  const t = useRef(0); const head = useRef<THREE.Mesh>(null!);
  const swim = useMemo(() => swimMaterial('flow', 0, 0, 1, { vertexColors: false, color: '#a8508c', emissive: '#40103a', side: THREE.FrontSide }), []);
  const arms = useRef<THREE.Group>(null!);
  const geos = useMemo(() => Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * Math.PI * 2, r = (x: number) => [Math.cos(a) * x, Math.sin(a) * x];
    const pts = [[0.2, 0], [0.55, -0.35], [0.9, -0.2], [1.0, 0.15], [0.82, 0.3]].map(([x, y]) => new THREE.Vector3(r(x)[0], y, r(x)[1]));
    const c = new THREE.CatmullRomCurve3(pts), g = new THREE.TubeGeometry(c, 40, 0.13, 8), p = g.attributes.position, v = new THREE.Vector3();
    for (let j = 0; j < p.count; j++) { const u = Math.floor(j / 9) / 40, o = c.getPointAt(u); v.fromBufferAttribute(p, j).sub(o).multiplyScalar(1 - 0.85 * u).add(o); p.setXYZ(j, v.x, v.y, v.z); }
    return g;
  }), []);
  useFrame((_, d) => {
    t.current += step(d); const s = t.current;
    head.current.scale.set(0.42, 0.55 * (1 + 0.07 * Math.sin((s * 2 * Math.PI) / 4.2)), 0.42);
    arms.current.children.forEach((m, i) => { m.rotation.y = Math.sin(s * 0.8 + i) * 0.14; m.rotation.z = Math.sin(s * 0.6 + i * 2) * 0.07; });
  });
  return (
    <group position={[-0.1, 3.0, -0.1]}>
      <mesh ref={head} position={[0, 0.45, 0]} material={swim.material}><sphereGeometry args={[1, 28, 20]} /></mesh>
      {[-1, 1].map((x) => <mesh key={x} position={[x * 0.2, 0.3, 0.38]}><sphereGeometry args={[0.075, 12, 12]} /><meshBasicMaterial color="#ffd26a" /></mesh>)}
      <group ref={arms}>{geos.map((g, i) => <mesh key={i} geometry={g} material={swim.material} />)}</group>
    </group>
  );
}

export function Turtles() {
  const refs = useRef<(THREE.Group | null)[]>([]); const curve = useMemo(() => curveOf('path.turtle.arc'), []); const t = useRef(0);
  useFrame((_, d) => {
    t.current += step(d);
    refs.current.forEach((g, i) => {
      if (!g) return; const u = (t.current / 90 + i * 0.45) % 1, p = curve.getPointAt(u);
      g.position.copy(p); g.lookAt(p.clone().add(curve.getTangentAt(u)));
      const f = Math.sin((t.current * 2 * Math.PI) / 3.8 + i);
      g.children.slice(3).forEach((fl, j) => { fl.rotation.z = (j % 2 ? -1 : 1) * f * (j < 2 ? 0.6 : 0.2); });
    });
  });
  return <>{[0, 1].map((i) => (
    <group key={i} ref={(g) => { refs.current[i] = g; }}>
      <mesh scale={[0.6, 0.28, 0.75]}><sphereGeometry args={[1, 18, 12]} /><meshStandardMaterial color="#6f7a48" flatShading emissive="#132214" /></mesh>
      <mesh position={[0, -0.08, 0]} scale={[0.52, 0.16, 0.66]}><sphereGeometry args={[1, 16, 10]} /><meshStandardMaterial color="#cdbd85" /></mesh>
      <mesh position={[0, 0.02, 0.88]} scale={[0.2, 0.17, 0.27]}><sphereGeometry args={[1, 12, 10]} /><meshStandardMaterial color="#8a9a68" /></mesh>
      {[[1, 0.4], [-1, 0.4], [1, -0.5], [-1, -0.5]].map(([x, z], j) => (
        <group key={j} position={[x * 0.45, -0.05, z]}><mesh position={[x * 0.35, 0, -0.1]} rotation={[0, x * 0.45, 0]} scale={[j < 2 ? 0.5 : 0.28, 0.04, 0.15]}><sphereGeometry args={[1, 12, 8]} /><meshStandardMaterial color="#7d8c5c" /></mesh></group>
      ))}
    </group>
  ))}</>;
}

/** Instanced boids: separation, alignment, cohesion, bounds, predator and pointer avoidance. */
export function Fish({ origin, count }: { origin: number[]; count: number }) {
  const S = species['species.tropical'], B = S.allowedMovementVolume;
  const mesh = useRef<THREE.InstancedMesh>(null!);
  const geo = useMemo(fishGeometry, []);
  const swim = useMemo(() => swimMaterial('lateral', 0.09, 7, 1, { emissive: '#0c2a40', roughness: 0.35, metalness: 0.3 }), []);
  const fish = useMemo(() => {
    const r = rnd(20261223), colors = ['#ffd23f', '#3fd6ff', '#ff8a4c', '#cfe9f5', '#7a8cff'];
    return Array.from({ length: count }, (_, i) => {
      const school = i % 5, home = new THREE.Vector3([-17, 15, -8, 22, 4][school], [2, 6, 10, 1.5, 0.5][school], [-18, -21, -28, -16, -15][school]);
      return { school, home, p: home.clone().add(new THREE.Vector3(r() * 6 - 3, r() * 3 - 1.5, r() * 4 - 2)), v: new THREE.Vector3(r() - 0.5, (r() - 0.5) * 0.2, r() - 0.5).normalize(), s: 0.6 + r() * 0.7, speed: 0.9 + r() * 0.9, color: new THREE.Color(colors[school]).offsetHSL(0, 0, r() * 0.12 - 0.06), seed: r() * 100 };
    });
  }, [count]);
  const tmp = useMemo(() => ({ o: new THREE.Object3D(), a: new THREE.Vector3(), sep: new THREE.Vector3(), ali: new THREE.Vector3(), coh: new THREE.Vector3(), ray: new THREE.Raycaster(), q: new THREE.Vector3(), t: 0, colored: false }), []);
  useFrame(({ camera }, d) => {
    const dt = step(d), T = tmp, m = mesh.current; T.t += dt; swim.uniforms.uTime.value = T.t; swim.uniforms.uFreq.value = 2.2 * 6.283;
    T.ray.setFromCamera(new THREE.Vector2(live.pointer.x, live.pointer.y), camera);
    fish.forEach((f, i) => {
      T.sep.set(0, 0, 0); T.ali.set(0, 0, 0); T.coh.set(0, 0, 0); let n = 0;
      for (let j = f.school; j < fish.length && n < 7; j += 5) {
        const g = fish[(j + i) % fish.length]; if (g === f || g.school !== f.school) continue;
        const dist = f.p.distanceTo(g.p); if (dist > 3) continue; n++;
        T.ali.add(g.v); T.coh.add(g.p); if (dist < 0.8) T.sep.add(T.q.copy(f.p).sub(g.p).divideScalar(dist * dist + 0.05));
      }
      T.a.set(0, 0, 0);
      if (n) T.a.addScaledVector(T.sep, 0.5).addScaledVector(T.ali.divideScalar(n).sub(f.v), 1).addScaledVector(T.coh.divideScalar(n).sub(f.p), 0.35);
      const wander = T.t * 0.11 + f.school * 1.9;
      T.q.set(f.home.x + Math.sin(wander) * 9, f.home.y + Math.sin(wander * 1.7) * 2, f.home.z + Math.cos(wander) * 4).sub(f.p);
      T.a.addScaledVector(T.q, 0.09);
      T.a.y += Math.sin(T.t + f.seed) * 0.15;
      if (live.pointerActive) {
        T.q.copy(f.p).add(T.a.clone().set(origin[0], origin[1], origin[2]).multiplyScalar(0)); T.q.x += origin[0]; T.q.y += origin[1]; T.q.z += origin[2];
        const near = T.ray.ray.closestPointToPoint(T.q, new THREE.Vector3()), away = T.q.sub(near), l = away.length();
        if (l < 2.5) T.a.addScaledVector(away.normalize(), (2.5 - l) * 4);
      }
      (['x', 'y', 'z'] as const).forEach((ax, k) => {
        if (f.p[ax] < B.min[k] + 1.5) T.a[ax] += 4; if (f.p[ax] > B.max[k] - 1.5) T.a[ax] -= 4;
      });
      f.v.addScaledVector(T.a, dt).clampLength(0.5, f.speed * 1.4); f.v.y *= 0.99;
      f.p.addScaledVector(f.v, dt);
      (['x', 'y', 'z'] as const).forEach((ax, k) => { f.p[ax] = THREE.MathUtils.clamp(f.p[ax], B.min[k] + 0.2, B.max[k] - 0.2); });
      T.o.position.copy(f.p); T.o.lookAt(T.q.copy(f.p).add(f.v).add(new THREE.Vector3(...(origin as [number, number, number])))); T.o.scale.setScalar(f.s * 0.75); T.o.updateMatrix();
      m.setMatrixAt(i, T.o.matrix); if (!T.colored) m.setColorAt(i, f.color);
    });
    m.instanceMatrix.needsUpdate = true; if (!T.colored && m.instanceColor) { m.instanceColor.needsUpdate = true; T.colored = true; }
  });
  return <instancedMesh key={count} ref={mesh} args={[geo, swim.material, count]} frustumCulled={false} />;
}

const jellyVertex = shaders['shader.jellyfish'].glsl.replace(/instanceMatrix\*/g, '').replace(/\*mat3\(instanceMatrix\)/g, '').replace('attribute float aPhase;', 'uniform float aPhase;');
const jellyFragment = shaders['shader.jellyGlow'].glsl;
const tentacleVertex = `uniform float uTime; uniform float aPhase; varying float vA;
void main(){ vec3 p=position; float k=-p.y; p.x+=sin(uTime*1.3+k*2.6+aPhase*6.0+position.z*9.0)*0.14*k; p.z+=cos(uTime*1.1+k*2.2+position.x*7.0)*0.12*k;
 vA=1.0-clamp(k/2.6,0.0,1.0); gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0); }`;
const tentacleFragment = `uniform vec3 uColor; uniform float uIntensity; varying float vA; void main(){ gl_FragColor=vec4(uColor*uIntensity, vA*0.75); }`;
const bellGeo = new THREE.SphereGeometry(1, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.55);
const tentacleGeo = (() => {
  const pts: number[] = [];
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2, r = i % 3 ? 0.82 : 0.3, len = 1.6 + ((i * 7) % 5) * 0.25;
    for (let j = 0; j < 16; j++) for (const k of [j, j + 1]) pts.push(Math.cos(a) * r * (1 - k / 40), (-k / 16) * len, Math.sin(a) * r * (1 - k / 40));
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); return g;
})();

export function Jelly({ home, size, color, phase, select, drift = 0.35 }: { home: number[]; size: number; color: string; phase: number; select?: string; drift?: number }) {
  const ref = useRef<THREE.Group>(null!);
  const u = useMemo(() => ({ uTime: { value: phase * 9 }, uPeriod: { value: 3.2 }, uContract: { value: 0.22 }, aPhase: { value: phase }, uColor: { value: new THREE.Color(color) }, uIntensity: { value: 1 } }), [phase, color]);
  const sel = useRef(0);
  useFrame((_, d) => {
    u.uTime.value += step(d); const t = u.uTime.value;
    sel.current = THREE.MathUtils.damp(sel.current, select && useStore.getState().selected === select ? 1 : 0, 2.5, d);
    const k = sel.current;
    ref.current.position.set(home[0] + Math.sin(t * 0.21 + phase * 7) * drift * 0.5, home[1] + Math.sin(t * 0.33 + phase * 11) * drift, home[2] + Math.cos(t * 0.17 + phase * 5) * drift * 0.3 + k * 0.35);
    ref.current.rotation.z = Math.sin(t * 0.27 + phase * 3) * 0.12;
    ref.current.scale.setScalar(size * (1 + 0.12 * k));
    u.uIntensity.value = 0.85 + 0.3 * Math.sin((t / 3.2) * 6.283 + phase * 6.283) + k * 1.2;
  });
  const common = { uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
  return (
    <group ref={ref}>
      <mesh geometry={bellGeo}><shaderMaterial {...common} vertexShader={jellyVertex} fragmentShader={jellyFragment} side={THREE.DoubleSide} /></mesh>
      <mesh scale={0.45} position={[0, 0.25, 0]}><sphereGeometry args={[1, 16, 10]} /><meshBasicMaterial color={color} transparent opacity={0.35} blending={THREE.AdditiveBlending} depthWrite={false} /></mesh>
      <lineSegments geometry={tentacleGeo}><shaderMaterial {...common} vertexShader={tentacleVertex} fragmentShader={tentacleFragment} /></lineSegments>
    </group>
  );
}
