'use client';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Bloom, EffectComposer, Vignette } from '@react-three/postprocessing';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { modes, scenes, spec, tanks } from './data';
import { Room } from './room';
import { live, useStore } from './store';

const V = (a: number[]) => new THREE.Vector3(...(a as [number, number, number]));
const shots: any[] = spec.cameraSystem.shots;
const transitions = spec.transitionSystem.transitions.map((t: any) => ({ ...t, curve: new THREE.CatmullRomCurve3(t.cameraPathWorld.map(V), false, 'centripetal') }));
const smooth = (x: number) => -(Math.cos(Math.PI * x) - 1) / 2;
const clamp01 = THREE.MathUtils.clamp;

/** Camera pose for a scroll progress value. */
function pose(p: number, pos: THREE.Vector3, look: THREE.Vector3) {
  const ti = transitions.findIndex((t: any) => p > t.scrollRange[0] && p < t.scrollRange[1]);
  if (ti >= 0) {
    const t = transitions[ti], k = smooth((p - t.scrollRange[0]) / (t.scrollRange[1] - t.scrollRange[0]));
    t.curve.getPointAt(k, pos);
    const ahead = t.curve.getPointAt(Math.min(1, k + 0.08)); ahead.y -= 0.3;
    look.copy(V(shots[ti].lookAtEnd)).lerp(ahead, smooth(clamp01(k / 0.25, 0, 1))).lerp(V(shots[ti + 1].lookAtStart), smooth(clamp01((k - 0.7) / 0.3, 0, 1)));
    return { fov: THREE.MathUtils.lerp(shots[ti].fovDeg, shots[ti + 1].fovDeg, k), room: k < 0.5 ? ti : ti + 1, visible: [ti, ti + 1] };
  }
  let i = shots.findIndex((s) => p <= s.scroll[1] + 1e-6); if (i < 0) i = shots.length - 1;
  const s = shots[i], k = smooth(clamp01((p - s.scroll[0]) / (s.scroll[1] - s.scroll[0]), 0, 1));
  pos.copy(V(s.positionStart)).lerp(V(s.positionEnd), k); look.copy(V(s.lookAtStart));
  return { fov: s.fovDeg, room: i, visible: [i] };
}

function Director() {
  const { camera, scene, gl, size } = useThree();
  const st = useRef({ p: 0, pos: new THREE.Vector3(), look: new THREE.Vector3(), cur: new THREE.Vector3(), tLook: new THREE.Vector3(), init: false, px: 0, py: 0 });
  const fog = useMemo(() => new THREE.FogExp2('#062B42', 0.018), []);
  const dome = useRef<THREE.Mesh>(null!), key = useRef<THREE.DirectionalLight>(null!);
  const sky = useMemo(() => ({ uTop: { value: new THREE.Color('#1784b4') }, uMid: { value: new THREE.Color('#09557C') }, uBot: { value: new THREE.Color('#031221') } }), []);
  useEffect(() => { scene.fog = fog; }, [scene, fog]);
  useFrame((_, d) => {
    const s = useStore.getState(), c = camera as THREE.PerspectiveCamera, S = st.current;
    live.speed = s.paused ? 0 : (modes.find((m) => m.id === s.mode)?.creatureSpeedMultiplier ?? 1) * (s.reduced ? 0.4 : 1);
    live.time += Math.min(d, 0.05) * live.speed;
    S.p = s.reduced ? live.scroll : THREE.MathUtils.damp(S.p, live.scroll, 5, d);
    const r = pose(S.p, S.pos, S.look);
    if (r.room !== s.room || r.visible.join() !== s.visible.join()) s.set({ room: r.room, visible: r.visible, selected: null });
    let fov = r.fov;
    // keep the composition's width on narrow screens
    const aspect = size.width / size.height, wantH = aspect < 1 ? [43, 56, 56, 56, 56, 36][r.room] : 78;
    fov = Math.min(92, Math.max(fov, THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(wantH) / 2) / aspect))));
    const sel = s.selected, room = scenes[r.room];
    const obj = sel && room.objects.find((o: any) => o.contentRef === sel && o.type === 'cylinderTank');
    if (obj) {
      const t = tanks[obj.tankId], o = V(room.worldOrigin).add(V(t.basePosition));
      if (sel!.startsWith('exhibit.')) o.z += 2;
      const side = aspect > 1 ? 2.2 : 0;
      S.look.set(o.x + side, o.y + t.heightM * 0.6, o.z); S.pos.set(o.x + side, o.y + t.heightM * 0.6, o.z + (aspect < 1 ? 14 : 12));
    } else if (!s.reduced) {
      S.px = THREE.MathUtils.damp(S.px, live.pointer.x, 3, d); S.py = THREE.MathUtils.damp(S.py, live.pointer.y, 3, d);
      S.pos.x += S.px * 0.35; S.pos.y += S.py * 0.2 + Math.sin(live.time * 0.7) * 0.05;
    }
    const lambda = s.reduced || !S.init ? 1000 : sel ? 3 : 8;
    S.cur.x = THREE.MathUtils.damp(S.cur.x, S.pos.x, lambda, d); S.cur.y = THREE.MathUtils.damp(S.cur.y, S.pos.y, lambda, d); S.cur.z = THREE.MathUtils.damp(S.cur.z, S.pos.z, lambda, d);
    S.tLook.lerp(S.look, S.init ? Math.min(1, d * lambda) : 1); S.init = true;
    c.position.copy(S.cur); c.lookAt(S.tLook); if (Math.abs(c.fov - fov) > 0.01) { c.fov = fov; c.updateProjectionMatrix(); }
    // atmosphere
    const mode = modes.find((m) => m.id === s.mode)!;
    const col = new THREE.Color(room.fog.color);
    fog.color.lerp(col, Math.min(1, d * 2)); fog.density = THREE.MathUtils.damp(fog.density, room.fog.density * mode.fogDensityMultiplier * 0.8, 2, d);
    gl.toneMappingExposure = THREE.MathUtils.damp(gl.toneMappingExposure, mode.exposure * 1.1, 2, d);
    sky.uMid.value.copy(fog.color); sky.uTop.value.copy(fog.color).lerp(new THREE.Color(room.keyLightColor), 0.45 * mode.exposure);
    dome.current.position.copy(c.position); key.current.color.lerp(new THREE.Color(room.keyLightColor), Math.min(1, d * 2));
  });
  return <>
    <mesh ref={dome} frustumCulled={false} renderOrder={-10}><sphereGeometry args={[140, 32, 16]} /><shaderMaterial uniforms={sky} side={THREE.BackSide} depthWrite={false} fog={false}
      vertexShader="varying vec3 vDir; void main(){ vDir=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }"
      fragmentShader={"uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uBot; varying vec3 vDir; void main(){ float y=vDir.y; vec3 c=y>0.0?mix(uMid,uTop,smoothstep(0.0,0.6,y)):mix(uMid,uBot,smoothstep(0.0,0.45,-y)); gl_FragColor=vec4(c,1.0); \n#include <colorspace_fragment>\n }"} /></mesh>
    <hemisphereLight args={['#8fdcf5', '#06182a', 1.4]} />
    <directionalLight ref={key} position={[4, 25, 8]} intensity={2} />
    <directionalLight position={[-12, 6, 20]} intensity={0.5} color="#FFD9A0" />
  </>;
}

function Tunnels() {
  const visible = useStore((s) => s.visible);
  const geos = useMemo(() => transitions.map((t: any) => {
    const pts = Array.from({ length: 60 }, (_, i) => t.curve.getPointAt(0.24 + (i / 59) * 0.56));
    const c = new THREE.CatmullRomCurve3(pts);
    return { tube: new THREE.TubeGeometry(c, 80, t.tunnelRadiusM, 24), rings: Array.from({ length: 11 }, (_, i) => ({ p: c.getPointAt(i / 10), t: c.getTangentAt(i / 10) })) };
  }), []);
  return <>{geos.map((g: any, i: number) => visible.length === 2 && visible[0] === i && (
    <group key={i}>
      <mesh geometry={g.tube}><meshBasicMaterial color="#9fe4ff" transparent opacity={0.06} side={THREE.DoubleSide} depthWrite={false} /></mesh>
      {g.rings.map((r: any, j: number) => <mesh key={j} position={r.p} quaternion={new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), r.t)}><torusGeometry args={[3.2, 0.06, 8, 64]} /><meshBasicMaterial color={j % 2 ? '#FFD9A0' : '#5DC9EA'} toneMapped={false} /></mesh>)}
    </group>
  ))}</>;
}

export default function World() {
  const visible = useStore((s) => s.visible), tier = useStore((s) => s.tier), paused = useStore((s) => s.paused);
  return (
    <Canvas className="world" aria-hidden="true" dpr={[1, tier === 'mobile' ? 1.25 : 1.75]} camera={{ fov: 50, near: 0.1, far: 220, position: [0, 2.6, 12] }}
      gl={{ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: false }} eventSource={typeof document !== 'undefined' ? document.body : undefined} eventPrefix="client"
      onCreated={() => setTimeout(() => useStore.getState().set({ ready: true }), 600)}>
      <Director />
      {scenes.map((s, i) => visible.includes(i) && <Room key={s.id} scene={s} />)}
      <Tunnels />
      {tier === 'desktop' && <EffectComposer multisampling={4}><Bloom intensity={0.6} luminanceThreshold={0.62} mipmapBlur /><Vignette darkness={0.55} offset={0.25} /></EffectComposer>}
    </Canvas>
  );
}
