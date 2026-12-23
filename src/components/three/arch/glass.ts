import * as THREE from "three";
import { U } from "@/lib/atmosphere";
import { CAUSTICS } from "@/lib/glsl";
import { FOG_FRAG, FOG_FRAG_HEAD, FOG_VERT, FOG_VERT_HEAD, foggedShader } from "@/lib/materials";

export interface GlassOpts {
  tint?: string;
  opacity?: number;
  streaks?: number;
  door?: THREE.Vector3 | null;
  side?: THREE.Side;
  rim?: string;
  rimStrength?: number;
  caustic?: number;
}

/**
 * Architectural glass: fresnel edge reflections, drifting reflection bands, caustic shimmer and
 * an optional circular door cut-out in local XY.
 */
export function glassMaterial(o: GlassOpts = {}) {
  return foggedShader({
    uniforms: {
      uTint: { value: new THREE.Color(o.tint ?? "#BFE9FF") },
      uRim: { value: new THREE.Color(o.rim ?? "#7FE6FF") },
      uRimStrength: { value: o.rimStrength ?? 0 },
      uOpacity: { value: o.opacity ?? 0.05 },
      uStreaks: { value: o.streaks ?? 1 },
      uCaustic: { value: o.caustic ?? 1 },
      uDoor: { value: o.door ?? new THREE.Vector3(0, 0, 0) },
      uDoorOn: { value: o.door ? 1 : 0 },
      uTime: U.uClock,
      uBio: U.uBio,
      uEmissive: U.uEmissive,
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorld; varying vec3 vN; varying vec3 vLocal; varying vec2 vUv;
      ${FOG_VERT_HEAD}
      void main(){
        vLocal = position; vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        vN = normalize(mat3(modelMatrix) * normal);
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;
        ${FOG_VERT}
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTint; uniform vec3 uRim; uniform float uRimStrength; uniform float uOpacity; uniform float uStreaks; uniform float uCaustic;
      uniform vec3 uDoor; uniform float uDoorOn; uniform float uTime; uniform float uBio; uniform float uEmissive;
      varying vec3 vWorld; varying vec3 vN; varying vec3 vLocal; varying vec2 vUv;
      ${CAUSTICS}
      ${FOG_FRAG_HEAD}
      void main(){
        if (uDoorOn > 0.5 && length(vLocal.xy - uDoor.xy) < uDoor.z) discard;
        vec3 V = normalize(cameraPosition - vWorld);
        vec3 N = normalize(vN);
        if (dot(N, V) < 0.0) N = -N;
        float ndv = clamp(dot(N, V), 0.0, 1.0);
        float fres = pow(1.0 - ndv, 4.0);
        float band = sin(vWorld.x * 0.42 + vWorld.z * 0.21 + vWorld.y * 0.05 + V.x * 2.6) * 0.5 + 0.5;
        band = smoothstep(0.86, 1.0, band) * uStreaks;
        float band2 = smoothstep(0.97, 1.0, sin(vWorld.x * 1.7 - vWorld.y * 0.3 + V.y * 4.0) * 0.5 + 0.5) * uStreaks;
        float cs = causticNet(vWorld.xy * 0.045 + vec2(vWorld.z * 0.02, 0.0), uTime * 0.35) * 0.12 * uCaustic;
        vec3 col = uTint * (0.04 + fres * 0.85) + vec3(0.85, 0.96, 1.0) * (band * 0.10 + band2 * 0.16) + uTint * cs;
        col += uRim * fres * uRimStrength * uEmissive * (1.0 + uBio * 0.6);
        float a = uOpacity + fres * 0.5 + band * 0.04 + band2 * 0.06 + cs * 0.25;
        gl_FragColor = vec4(col, clamp(a, 0.0, 0.85));
        ${FOG_FRAG}
      }
    `,
    transparent: true,
    depthWrite: false,
    side: o.side ?? THREE.DoubleSide,
  });
}

let metal: THREE.MeshStandardMaterial | null = null;
export function metalMaterial() {
  if (!metal) metal = new THREE.MeshStandardMaterial({ color: "#54626E", roughness: 0.28, metalness: 0.95, envMapIntensity: 1.1 });
  return metal;
}
let darkMetal: THREE.MeshStandardMaterial | null = null;
export function darkMetalMaterial() {
  if (!darkMetal) darkMetal = new THREE.MeshStandardMaterial({ color: "#1b252e", roughness: 0.35, metalness: 0.9, envMapIntensity: 0.9 });
  return darkMetal;
}
let gold: THREE.MeshStandardMaterial | null = null;
export function goldMaterial() {
  if (!gold) gold = new THREE.MeshStandardMaterial({ color: "#E8B978", roughness: 0.3, metalness: 1, envMapIntensity: 1.2 });
  return gold;
}

const ledCache = new Map<string, THREE.ShaderMaterial>();
/** Emissive LED strip that responds to the atmosphere emissive multiplier and bloom. */
export function ledMaterial(color = "#FFD9A0", intensity = 2.2, unique = false) {
  const key = color + intensity;
  const hit = unique ? undefined : ledCache.get(key);
  if (hit) return hit;
  const m = foggedShader({
    uniforms: { uColor: { value: new THREE.Color(color) }, uIntensity: { value: intensity }, uEmissive: U.uEmissive, uHorror: U.uHorror, uTime: U.uClock },
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      ${FOG_VERT_HEAD}
      void main(){ vec4 wp = modelMatrix * vec4(position, 1.0); vWorld = wp.xyz; vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition; ${FOG_VERT} }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; uniform float uIntensity; uniform float uEmissive; uniform float uHorror; uniform float uTime;
      varying vec3 vWorld;
      ${FOG_FRAG_HEAD}
      void main(){
        // abyss mode: practical lights brown out and flicker gently (well under 3 flashes per second)
        float flick = 1.0 - uHorror * (0.45 + 0.25 * step(0.92, fract(sin(floor(uTime * 2.0) * 12.9898 + vWorld.z * 0.05) * 43758.5)));
        gl_FragColor = vec4(uColor * uIntensity * uEmissive * flick, 1.0);
        ${FOG_FRAG}
      }
    `,
  });
  if (!unique) ledCache.set(key, m);
  return m;
}
