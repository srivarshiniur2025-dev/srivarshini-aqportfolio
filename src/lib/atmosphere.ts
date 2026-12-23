import * as THREE from "three";
import { modes, scenes, type ModeId } from "@/spec";

/**
 * Shared uniforms. Every custom material references these objects directly,
 * so one per-frame update drives the whole aquarium.
 */
export const U = {
  uTime: { value: 0 },
  /** wall-clock time for things that should run even when creatures are paused (UI glints) */
  uClock: { value: 0 },
  uEmissive: { value: 1 },
  uSurface: { value: 1 },
  uHorror: { value: 0 },
  uBio: { value: 0 },
  uCalm: { value: 0 },
  uGodRays: { value: 1 },
  uCaustic: { value: 1 },
  uFogColor: { value: new THREE.Color("#062B42") },
  uPointerWorld: { value: new THREE.Vector3(1e4, 1e4, 1e4) },
  uPointerStrength: { value: 0 },
  /** world-space pointer ray, for shader-side proximity (corals, kelp) */
  uRayO: { value: new THREE.Vector3() },
  uRayD: { value: new THREE.Vector3(0, 0, -1) },
  uWhaleShadow: { value: 0 },
};

export interface ModeTarget {
  fogMul: number;
  exposure: number;
  emissive: number;
  saturation: number;
  speed: number;
  surface: number;
  horror: number;
  bio: number;
  calm: number;
  godRays: number;
  caustic: number;
  fogTint: THREE.Color;
  fogTintAmount: number;
  grade: THREE.Color;
}

function base(id: ModeId) {
  const m = modes.find((x) => x.id === id)!;
  return {
    fogMul: m.fogDensityMultiplier,
    exposure: m.exposure,
    emissive: m.emissiveMultiplier,
    saturation: m.saturation,
    speed: m.creatureSpeedMultiplier,
  };
}

export const MODE_TARGETS: Record<ModeId, ModeTarget> = {
  "mode.day": {
    ...base("mode.day"),
    surface: 1,
    horror: 0,
    bio: 0,
    calm: 0,
    godRays: 1,
    caustic: 1,
    fogTint: new THREE.Color("#062B42"),
    fogTintAmount: 0,
    grade: new THREE.Color(1, 1, 1),
  },
  "mode.midnight": {
    ...base("mode.midnight"),
    surface: 0.3,
    horror: 0,
    bio: 1,
    calm: 0,
    godRays: 0.22,
    caustic: 0.25,
    fogTint: new THREE.Color("#020b1f"),
    fogTintAmount: 0.75,
    grade: new THREE.Color(0.86, 0.95, 1.12),
  },
  "mode.abyss": {
    ...base("mode.abyss"),
    surface: 0.12,
    horror: 1,
    bio: 0,
    calm: 0,
    godRays: 0.12,
    caustic: 0.15,
    fogTint: new THREE.Color("#03080a"),
    fogTintAmount: 0.85,
    grade: new THREE.Color(1.08, 0.92, 0.9),
  },
  "mode.calm": {
    ...base("mode.calm"),
    surface: 1,
    horror: 0,
    bio: 0,
    calm: 1,
    godRays: 0.8,
    caustic: 0.7,
    fogTint: new THREE.Color("#0a4a68"),
    fogTintAmount: 0.25,
    grade: new THREE.Color(0.98, 1.0, 1.02),
  },
};

/** Live, blended values (read by post-processing, creatures and audio). */
export const live = {
  fogMul: 1,
  exposure: 1.05,
  emissive: 1,
  saturation: 1,
  speed: 1,
  horror: 0,
  bio: 0,
  calm: 0,
  fogTintAmount: 0,
  fogTint: new THREE.Color("#062B42"),
  grade: new THREE.Color(1, 1, 1),
};

const sceneFog = scenes.map((s) => ({ color: new THREE.Color(s.fog.color), density: s.fog.density }));
const tmpC = new THREE.Color();

/** Fog colour/density for a continuous room coordinate, before atmosphere mode. */
export function fogAt(roomCoord: number, outColor: THREE.Color): number {
  const i = Math.max(0, Math.min(sceneFog.length - 1, Math.floor(roomCoord)));
  const j = Math.min(sceneFog.length - 1, i + 1);
  const f = roomCoord - i;
  outColor.copy(sceneFog[i].color).lerp(sceneFog[j].color, f);
  // tunnels are a little clearer so the descent reads
  const tun = Math.sin(Math.PI * Math.min(1, Math.max(0, f)));
  return THREE.MathUtils.lerp(sceneFog[i].density, sceneFog[j].density, f) * (1 - 0.25 * tun);
}

/** Blend live atmosphere values toward the target mode. ~2 s to settle (spec modeSwitchSec). */
export function blendAtmosphere(target: ModeTarget, dt: number) {
  const k = 1 - Math.exp(-2.6 * dt);
  live.fogMul += (target.fogMul - live.fogMul) * k;
  live.exposure += (target.exposure - live.exposure) * k;
  live.emissive += (target.emissive - live.emissive) * k;
  live.saturation += (target.saturation - live.saturation) * k;
  live.speed += (target.speed - live.speed) * k;
  live.horror += (target.horror - live.horror) * k;
  live.bio += (target.bio - live.bio) * k;
  live.calm += (target.calm - live.calm) * k;
  live.fogTintAmount += (target.fogTintAmount - live.fogTintAmount) * k;
  live.fogTint.lerp(target.fogTint, k);
  live.grade.lerp(target.grade, k);
  U.uEmissive.value = live.emissive;
  U.uSurface.value += (target.surface - U.uSurface.value) * k;
  U.uHorror.value = live.horror;
  U.uBio.value = live.bio;
  U.uCalm.value = live.calm;
  U.uGodRays.value += (target.godRays - U.uGodRays.value) * k;
  U.uCaustic.value += (target.caustic - U.uCaustic.value) * k;
  return tmpC;
}
