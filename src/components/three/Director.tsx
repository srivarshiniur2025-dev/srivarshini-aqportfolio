"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { U, MODE_TARGETS, blendAtmosphere, fogAt, live } from "@/lib/atmosphere";
import { audio } from "@/lib/audio";
import { runtime, useApp } from "@/state/store";

const fogColor = new THREE.Color();
const raycaster = new THREE.Raycaster();

/** Global per-frame systems: creature clock, atmosphere mode blending, fog, pointer ray, audio. */
export default function Director() {
  const { scene, camera } = useThree();
  const hidden = useRef(false);

  useEffect(() => {
    const onVis = () => (hidden.current = document.hidden);
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  useEffect(
    () =>
      useApp.subscribe((s, prev) => {
        if (s.mode !== prev.mode) audio.applyMode(s.mode, 2);
        if (s.sound !== prev.sound) void audio.enable(s.sound);
      }),
    [],
  );

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const { mode, paused, reducedMotion } = useApp.getState();
    blendAtmosphere(MODE_TARGETS[mode], dt);

    const targetSpeed = paused ? 0 : reducedMotion ? 0.3 : live.speed;
    runtime.speed += (targetSpeed - runtime.speed) * (1 - Math.exp(-4 * dt));
    if (!hidden.current) runtime.time += dt * runtime.speed;
    U.uTime.value = runtime.time;
    U.uClock.value = state.clock.elapsedTime;

    // fog follows the descent, tinted by the atmosphere mode
    const density = fogAt(runtime.roomCoord, fogColor);
    fogColor.lerp(live.fogTint, live.fogTintAmount);
    const fog = scene.fog as THREE.FogExp2;
    fog.color.copy(fogColor);
    fog.density = density * live.fogMul * 0.72;
    (scene.background as THREE.Color).copy(fogColor).multiplyScalar(0.9);
    U.uFogColor.value.copy(fogColor);

    // pointer ray in world space (used by fish, corals, jellyfish currents)
    raycaster.setFromCamera(runtime.pointer, camera);
    runtime.ray.copy(raycaster.ray);
    U.uRayO.value.copy(raycaster.ray.origin);
    U.uRayD.value.copy(raycaster.ray.direction);
    U.uPointerStrength.value += ((runtime.pointerActive ? 1 : 0) - U.uPointerStrength.value) * (1 - Math.exp(-3 * dt));

    audio.update(dt, runtime.roomCoord, camera, runtime.whale);
  });

  return null;
}
