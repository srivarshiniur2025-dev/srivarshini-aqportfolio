'use client';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { shaders, spec } from './data';
import { live, useStore } from './store';

const [surfaceV, surfaceF] = shaders['shader.waterSurface'].glsl.split('// fragment');
const passUv = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }';
const passWorld = 'varying vec3 vWorld; void main(){ vec4 w=modelMatrix*vec4(position,1.0); vWorld=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }';

function useClock(u: { uTime: { value: number } }) { useFrame((_, d) => { u.uTime.value += Math.min(d, 0.05) * live.speed; }); return u; }

export function WaterSurface() {
  const u = useClock(useMemo(() => ({ uTime: { value: 0 }, uDeep: { value: new THREE.Color('#0a5075') }, uBright: { value: new THREE.Color('#2a89ae') } }), []));
  return <mesh position={[0, 26, -30]} rotation={[Math.PI / 2, 0, 0]}><planeGeometry args={[180, 110, 128, 96]} /><shaderMaterial uniforms={u} vertexShader={surfaceV.replace('// vertex', '')} fragmentShader={surfaceF} transparent side={THREE.DoubleSide} /></mesh>;
}
export function Caustics({ w = 28, d = 24, y = 0.015, z = 2, strength = 0.16 }) {
  const u = useClock(useMemo(() => ({ uTime: { value: 0 }, uColor: { value: new THREE.Color('#7FE6FF') }, uScale: { value: 0.09 }, uStrength: { value: strength } }), [strength]));
  return <mesh position={[0, y, z]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}><planeGeometry args={[w, d]} /><shaderMaterial uniforms={u} vertexShader={passWorld} fragmentShader={shaders['shader.caustics'].glsl} transparent depthWrite={false} blending={THREE.AdditiveBlending} /></mesh>;
}
export function GodRays() {
  const u = useClock(useMemo(() => ({ uTime: { value: 0 }, uColor: { value: new THREE.Color('#7FE6FF') }, uIntensity: { value: 0.65 } }), []));
  return <>{[-34, -19, -7, 6, 18, 33].map((x, i) => (
    <mesh key={x} position={[x, 9, -24 - (i % 3) * 7]} rotation={[0, 0, -0.18 + i * 0.05]} raycast={() => null}>
      <planeGeometry args={[11, 36]} /><shaderMaterial uniforms={u} vertexShader={passUv} fragmentShader={shaders['shader.godRays'].glsl} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
    </mesh>
  ))}</>;
}

const sprite = () => {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d')!;
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
};
export function Particles({ id }: { id: string }) {
  const e = spec.particleSystem.emitters.find((p: any) => p.id === id);
  const tier = useStore((s) => s.tier);
  const n = Math.round(e.count * (tier === 'mobile' ? 0.35 : 1));
  const ref = useRef<THREE.Points>(null!);
  const tex = useMemo(sprite, []);
  const pos = useMemo(() => Float32Array.from({ length: n * 3 }, (_, i) => [-40 + Math.random() * 80, -4 + Math.random() * 28, -55 + Math.random() * 44][i % 3]), [n]);
  useFrame((_, d) => {
    const dt = Math.min(d, 0.05) * live.speed, a = ref.current.geometry.attributes.position as THREE.BufferAttribute, v = e.velocityMps;
    for (let i = 0; i < n; i++) {
      let x = a.getX(i) + v[0] * dt * 4, y = a.getY(i) + v[1] * dt * 2;
      if (y > 24) y = -4; if (y < -4) y = 24; if (x > 40) x = -40;
      a.setXY(i, x, y);
    }
    a.needsUpdate = true;
  });
  return <points ref={ref} frustumCulled={false}><bufferGeometry key={n}><bufferAttribute attach="attributes-position" args={[pos, 3]} /></bufferGeometry><pointsMaterial map={tex} size={e.sizeM * 6} color={e.colour} transparent opacity={0.65} depthWrite={false} blending={THREE.AdditiveBlending} /></points>;
}
