"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { U } from "@/lib/atmosphere";
import { CAUSTICS, NOISE } from "@/lib/glsl";
import { FOG_FRAG, FOG_FRAG_HEAD, FOG_VERT, FOG_VERT_HEAD, foggedShader } from "@/lib/materials";
import { runtime, useApp } from "@/state/store";
import { scenes } from "@/spec";
import { useRoom, useRoomFrame } from "../Room";
import { terrainHeight } from "@/lib/terrain";
import { rng } from "@/lib/random";

export const RO_OUTSIDE = -3;
export const RO_GLASS = -1;

/** Gradient water volume that surrounds the camera: dark abyss below, light falling from the surface above. */
export function Backdrop() {
  const ref = useRef<THREE.Mesh>(null);
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uFog: U.uFogColor, uSurface: U.uSurface, uTime: U.uClock, uDepth: { value: 0 }, uHorror: U.uHorror, uBio: U.uBio },
        vertexShader: /* glsl */ `
          varying vec3 vDir;
          void main(){ vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uFog; uniform float uSurface; uniform float uTime; uniform float uDepth; uniform float uHorror; uniform float uBio;
          varying vec3 vDir;
          ${NOISE}
          void main(){
            vec3 d = normalize(vDir);
            float y = d.y;
            float light = uSurface * (1.0 - uDepth * 0.75);
            vec3 upCol = mix(uFog * 1.5, vec3(0.16, 0.42, 0.52), 0.55);
            vec3 col = mix(uFog, upCol, smoothstep(0.02, 0.85, y) * light);
            col = mix(col, uFog * 0.28, smoothstep(0.0, -0.7, y));
            col += vec3(0.45, 0.8, 0.95) * pow(max(y, 0.0), 10.0) * 0.55 * light;
            // slow drifting light banks
            float n = snoise(vec3(d.xz * 2.0, uTime * 0.03)) * 0.5 + 0.5;
            col += uFog * n * 0.12 * smoothstep(-0.2, 0.6, y);
            // abyss: a faint warm glow far below, like something breathing
            col += vec3(0.25, 0.04, 0.03) * uHorror * smoothstep(-0.2, -0.9, y) * (0.5 + 0.5 * sin(uTime * 0.35)) * 0.25;
            gl_FragColor = vec4(col, 1.0);
          }
        `,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
      }),
    [],
  );
  useFrame(({ camera }) => {
    if (ref.current) ref.current.position.copy(camera.position);
    mat.uniforms.uDepth.value = Math.min(1, runtime.roomCoord / 5);
  });
  return (
    <mesh ref={ref} renderOrder={-10} frustumCulled={false} material={mat}>
      <sphereGeometry args={[150, 48, 24]} />
    </mesh>
  );
}

/** Water surface seen from below with Snell's window, following the descent. */
export function WaterSurface() {
  const ref = useRef<THREE.Mesh>(null);
  const mat = useMemo(
    () =>
      foggedShader({
        uniforms: {
          uTime: U.uTime,
          uDeep: { value: new THREE.Color("#09557C") },
          uBright: { value: new THREE.Color("#7FE6FF") },
          uSurface: U.uSurface,
        },
        vertexShader: /* glsl */ `
          uniform float uTime; varying float vH; varying vec3 vWorld;
          ${FOG_VERT_HEAD}
          void main(){
            vec3 p = position;
            vec4 w0 = modelMatrix * vec4(p, 1.0);
            float h = sin(w0.x * 1.25 + uTime * 1.1) * 0.09 + sin(w0.z * 0.9 - uTime * 0.8) * 0.06 + sin((w0.x + w0.z) * 2.1 + uTime * 1.7) * 0.03;
            p.z += h; vH = h;
            vec4 wp = modelMatrix * vec4(p, 1.0); vWorld = wp.xyz;
            vec4 mvPosition = viewMatrix * wp;
            gl_Position = projectionMatrix * mvPosition;
            ${FOG_VERT}
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uDeep; uniform vec3 uBright; uniform float uSurface; uniform float uTime;
          varying float vH; varying vec3 vWorld;
          ${CAUSTICS}
          ${FOG_FRAG_HEAD}
          void main(){
            vec3 V = normalize(vWorld - cameraPosition);
            float snell = smoothstep(0.55, 0.8, V.y);
            vec3 col = mix(uDeep, uBright, smoothstep(-0.05, 0.18, vH));
            float net = causticNet(vWorld.xz * 0.05 + uTime * 0.01, uTime * 0.4);
            col = mix(col * 0.25, col * 1.4 + vec3(0.6, 0.9, 1.0) * net * 0.6, snell);
            col *= uSurface;
            gl_FragColor = vec4(col, 0.92);
            ${FOG_FRAG}
          }
        `,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    [],
  );
  useFrame(({ camera }) => {
    if (!ref.current) return;
    const i = Math.max(0, Math.min(scenes.length - 1, Math.floor(runtime.roomCoord)));
    const j = Math.min(scenes.length - 1, i + 1);
    const f = runtime.roomCoord - i;
    const y = THREE.MathUtils.lerp(scenes[i].worldOrigin[1], scenes[j].worldOrigin[1], f) + 26;
    ref.current.position.set(camera.position.x, y, camera.position.z - 20);
  });
  return (
    <mesh ref={ref} rotation={[Math.PI / 2, 0, 0]} renderOrder={RO_OUTSIDE - 2} material={mat} frustumCulled={false}>
      <planeGeometry args={[260, 220, 128, 96]} />
    </mesh>
  );
}

function rayMaterial(color: string) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: U.uTime,
      uColor: { value: new THREE.Color(color) },
      uIntensity: U.uGodRays,
      uShadow: U.uWhaleShadow,
      uFogDensity: { value: 0.02 },
    },
    vertexShader: /* glsl */ `
      attribute float aSeed; varying vec2 vUv; varying float vSeed; varying float vDist;
      void main(){
        vUv = uv; vSeed = aSeed;
        vec4 c4 = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        vec3 c = c4.xyz;
        float w = length((modelMatrix * instanceMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz);
        float h = length((modelMatrix * instanceMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
        vec3 toCam = cameraPosition - c; toCam.y = 0.0;
        vec3 r = normalize(cross(vec3(0.0, 1.0, 0.0), toCam + vec3(1e-4)));
        vec3 down = normalize(vec3(0.16, -1.0, 0.08));
        vec3 wp = c + r * position.x * w * (1.0 + (-position.y) * 0.6) - down * position.y * h;
        vec4 mv = viewMatrix * vec4(wp, 1.0);
        vDist = length(mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform vec3 uColor; uniform float uIntensity; uniform float uShadow; uniform float uFogDensity;
      varying vec2 vUv; varying float vSeed; varying float vDist;
      void main(){
        float s = 0.5 + 0.5 * sin(vUv.x * 23.0 + uTime * 0.35 + vSeed * 31.0);
        s *= 0.5 + 0.5 * sin(vUv.x * 11.0 - uTime * 0.22 + vSeed * 17.0);
        s = 0.35 + s * 0.65;
        float edge = smoothstep(0.0, 0.35, vUv.x) * smoothstep(1.0, 0.65, vUv.x);
        float vert = smoothstep(0.0, 0.55, vUv.y) * smoothstep(1.0, 0.92, vUv.y);
        float flick = mix(0.55, 0.9, 0.5 + 0.5 * sin(uTime * (0.28 + vSeed * 0.2) + vSeed * 40.0));
        float fog = exp(-pow(uFogDensity * vDist * 0.8, 2.0));
        float near = smoothstep(0.5, 3.0, vDist);
        float a = s * edge * vert * flick * uIntensity * (1.0 - 0.72 * uShadow) * fog * near;
        gl_FragColor = vec4(uColor * a * 0.32, 1.0);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
}

/** Volumetric light shafts: additive cylindrical billboards falling from the surface (spec shader.godRays). */
type RayPlacement = { x: [number, number]; z: [number, number]; top: number; h: [number, number]; w: [number, number] };

function makeRays(n: number, place: RayPlacement, color: string, seed: number, renderOrder: number) {
  const r = rng(seed);
  const geo = new THREE.PlaneGeometry(1, 1);
  geo.translate(0, -0.5, 0);
  const im = new THREE.InstancedMesh(geo, rayMaterial(color), Math.max(1, n));
  const seeds = new Float32Array(Math.max(1, n));
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < n; i++) {
    m4.compose(
      new THREE.Vector3(r.range(...place.x), place.top, r.range(...place.z)),
      new THREE.Quaternion(),
      new THREE.Vector3(r.range(...place.w), r.range(...place.h), 1),
    );
    im.setMatrixAt(i, m4);
    seeds[i] = r.next();
  }
  im.count = n;
  geo.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seeds, 1));
  im.frustumCulled = false;
  im.renderOrder = renderOrder;
  return im;
}

export function GodRays({ inside = 3, outside = 7, seed = 1 }: { inside?: number; outside?: number; seed?: number }) {
  const { inner, outer } = useMemo(
    () => ({
      outer: makeRays(outside, { x: [-30, 30], z: [-46, -16], top: 26, h: [24, 34], w: [3, 8] }, "#7FE6FF", seed * 991, RO_OUTSIDE),
      inner: makeRays(inside, { x: [-7, 7], z: [-5, 7], top: 12.6, h: [12.6, 12.9], w: [1.2, 2.5] }, "#bdf3ff", seed * 313, 2),
    }),
    [seed, inside, outside],
  );

  useRoomFrame((state) => {
    const fog = state.scene.fog as THREE.FogExp2;
    (outer.material as THREE.ShaderMaterial).uniforms.uFogDensity.value = fog.density;
    (inner.material as THREE.ShaderMaterial).uniforms.uFogDensity.value = fog.density * 0.5;
  });
  return (
    <>
      <primitive object={outer} />
      {inside > 0 ? <primitive object={inner} /> : null}
    </>
  );
}

/** Marine snow that wraps around the camera; excluded from dry rooms and tunnels. Glows in bioluminescent mode. */
export function MarineSnow() {
  const quality = useApp((s) => s.quality);
  const isMobile = useApp((s) => s.isMobile);
  const count = Math.round(1500 * (isMobile ? 0.35 : quality === "low" ? 0.5 : 1));
  const { geo, mat } = useMemo(() => {
    const r = rng(55);
    const seeds = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      seeds[i * 3] = r.next();
      seeds[i * 3 + 1] = r.next();
      seeds[i * 3 + 2] = r.next();
      sizes[i] = r.range(0.6, 1.6);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(seeds, 3));
    geo.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: U.uTime,
        uCam: { value: new THREE.Vector3() },
        uCamDir: { value: new THREE.Vector3(0, 0, -1) },
        uBox: { value: new THREE.Vector3(64, 36, 64) },
        uDryMin: { value: new THREE.Vector3() },
        uDryMax: { value: new THREE.Vector3() },
        uTunnel: { value: 0 },
        uRayO: { value: new THREE.Vector3() },
        uRayD: { value: new THREE.Vector3() },
        uBio: U.uBio,
        uHorror: U.uHorror,
        uPixel: { value: 1 },
        uFogColor: U.uFogColor,
        uFogDensity: { value: 0.02 },
        uDensity: { value: 1 },
      },
      vertexShader: /* glsl */ `
        uniform float uTime; uniform vec3 uCam; uniform vec3 uCamDir; uniform vec3 uBox; uniform vec3 uDryMin; uniform vec3 uDryMax;
        uniform float uTunnel; uniform vec3 uRayO; uniform vec3 uRayD; uniform float uBio; uniform float uPixel; uniform float uFogDensity; uniform float uDensity;
        attribute float aSize; varying float vA; varying float vGlow;
        void main(){
          vec3 p = position * uBox + vec3(uTime * 0.03, -uTime * 0.02, uTime * 0.006);
          p += vec3(sin(uTime * 0.3 + position.y * 40.0), sin(uTime * 0.21 + position.x * 30.0) * 0.5, cos(uTime * 0.25 + position.z * 50.0)) * 0.35;
          p = mod(p - uCam + uBox * 0.5, uBox) - uBox * 0.5 + uCam;
          float hide = 0.0;
          if (all(greaterThan(p, uDryMin)) && all(lessThan(p, uDryMax))) hide = 1.0;
          vec3 rel = p - uCam;
          float along = dot(rel, uCamDir);
          float radial = length(rel - uCamDir * along);
          if (uTunnel > 0.5 && radial < 3.5) hide = 1.0;
          float rayDist = length(cross(p - uRayO, uRayD));
          vGlow = uBio * smoothstep(3.0, 0.0, rayDist);
          vec4 mv = viewMatrix * vec4(p, 1.0);
          float d = -mv.z;
          vA = (1.0 - hide) * exp(-pow(uFogDensity * d, 2.0)) * smoothstep(0.3, 2.0, d) * uDensity;
          gl_PointSize = aSize * uPixel * (1.0 + uBio * 0.6 + vGlow * 2.5) * 48.0 / max(d, 0.1);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uBio; uniform float uHorror; varying float vA; varying float vGlow;
        void main(){
          vec2 c = gl_PointCoord - 0.5; float r = length(c);
          float a = smoothstep(0.5, 0.0, r);
          vec3 base = mix(vec3(0.77, 0.86, 0.91), vec3(0.3, 1.0, 0.85), uBio);
          base = mix(base, vec3(0.6, 0.62, 0.58), uHorror * 0.6);
          vec3 col = base * (0.35 + uBio * 0.9 + vGlow * 3.0);
          gl_FragColor = vec4(col * a * vA, 1.0);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    return { geo, mat };
  }, [count]);

  useFrame((state) => {
    const u = mat.uniforms;
    u.uCam.value.copy(state.camera.position);
    state.camera.getWorldDirection(u.uCamDir.value);
    const room = Math.round(runtime.roomCoord);
    const o = scenes[Math.max(0, Math.min(scenes.length - 1, room))].worldOrigin;
    u.uDryMin.value.set(o[0] - 14.2, o[1] - 0.5, o[2] - 11);
    u.uDryMax.value.set(o[0] + 14.2, o[1] + 13.5, o[2] + 14.2);
    u.uTunnel.value = runtime.tunnelFactor;
    u.uRayO.value.copy(runtime.ray.origin);
    u.uRayD.value.copy(runtime.ray.direction);
    u.uPixel.value = state.gl.getPixelRatio();
    u.uFogDensity.value = (state.scene.fog as THREE.FogExp2).density;
    u.uDensity.value = 0.72 + Math.min(1, runtime.roomCoord / 5) * 0.7;
  });

  return <points geometry={geo} material={mat} frustumCulled={false} renderOrder={RO_OUTSIDE} />;
}

/** Bubble columns rising from vents on the reef (room-local). */
export function BubbleVents({ vents, perVent = 50, color = "#EAF7FF" }: { vents: [number, number][]; perVent?: number; color?: string }) {
  const room = useRoom();
  const { geo, mat } = useMemo(() => {
    const r = rng(vents.length * 31 + perVent);
    const n = vents.length * perVent;
    const base = new Float32Array(n * 3);
    const params = new Float32Array(n * 3);
    vents.forEach(([x, z], v) => {
      const y = terrainHeight(x + room.origin.x, z + room.origin.z) - room.origin.y;
      for (let k = 0; k < perVent; k++) {
        const i = v * perVent + k;
        base[i * 3] = x + r.range(-0.25, 0.25);
        base[i * 3 + 1] = y;
        base[i * 3 + 2] = z + r.range(-0.25, 0.25);
        params[i * 3] = r.next();
        params[i * 3 + 1] = r.range(0.7, 1.3);
        params[i * 3 + 2] = r.range(0.5, 1.6);
      }
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(base, 3));
    geo.setAttribute("aParams", new THREE.BufferAttribute(params, 3));
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime: U.uTime, uColor: { value: new THREE.Color(color) }, uPixel: { value: 1 }, uFogDensity: { value: 0.02 }, uHeight: { value: 28 } },
      vertexShader: /* glsl */ `
        uniform float uTime; uniform float uPixel; uniform float uFogDensity; uniform float uHeight;
        attribute vec3 aParams; varying float vA;
        void main(){
          float rise = 0.6 * aParams.y;
          float y = mod(aParams.x * uHeight + uTime * rise, uHeight);
          vec3 p = position + vec3(sin(uTime * 3.0 * aParams.y + aParams.x * 30.0) * 0.08 * (1.0 + y * 0.05), y, cos(uTime * 2.6 + aParams.x * 20.0) * 0.08 * (1.0 + y * 0.05));
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float d = -mv.z;
          vA = exp(-pow(uFogDensity * d, 2.0)) * smoothstep(uHeight, uHeight - 4.0, y) * smoothstep(0.0, 0.6, y);
          gl_PointSize = aParams.z * (1.0 + y * 0.02) * uPixel * 90.0 / max(d, 0.1);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor; varying float vA;
        void main(){
          vec2 c = gl_PointCoord - 0.5; float r = length(c) * 2.0;
          if (r > 1.0) discard;
          float rim = smoothstep(0.6, 0.95, r) * (1.0 - smoothstep(0.95, 1.0, r));
          float spec = smoothstep(0.25, 0.0, length(c - vec2(-0.16, -0.16)));
          float a = (rim * 0.9 + spec * 0.9 + 0.06) * vA;
          gl_FragColor = vec4(uColor * a, a);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    return { geo, mat };
  }, [vents, perVent, color, room.origin]);

  useRoomFrame((state) => {
    mat.uniforms.uPixel.value = state.gl.getPixelRatio();
    mat.uniforms.uFogDensity.value = (state.scene.fog as THREE.FogExp2).density;
  });
  return <points geometry={geo} material={mat} frustumCulled={false} renderOrder={RO_OUTSIDE} />;
}

export function useFogDensity() {
  const { scene } = useThree();
  return () => (scene.fog as THREE.FogExp2).density;
}
