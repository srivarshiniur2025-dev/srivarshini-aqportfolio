"use client";

import { RoundedBox } from "@react-three/drei";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { useMemo } from "react";
import * as THREE from "three";
import { audio } from "@/lib/audio";
import { runtime, useApp } from "@/state/store";
import { darkMetalMaterial, ledMaterial, metalMaterial } from "../arch/glass";
import { Kelp } from "../env/Seabed";
import { screenMaterial } from "./screens";

let fabric: THREE.MeshStandardMaterial | null = null;
let fabricLight: THREE.MeshStandardMaterial | null = null;
function fabrics() {
  if (!fabric) fabric = new THREE.MeshStandardMaterial({ color: "#0c2536", roughness: 0.92, metalness: 0 });
  if (!fabricLight) fabricLight = new THREE.MeshStandardMaterial({ color: "#163d55", roughness: 0.88, metalness: 0 });
  return { fabric, fabricLight };
}

type V3 = [number, number, number];

/** Low curved lounge sofa (spec asset.model.sofa stand-in) with a warm under-glow. */
export function Sofa({ position, rotationDeg = 0 }: { position: V3; rotationDeg?: number }) {
  const { fabric: f, fabricLight: fl } = fabrics();
  return (
    <group position={position} rotation={[0, THREE.MathUtils.degToRad(rotationDeg), 0]}>
      <RoundedBox args={[2.8, 0.36, 1.05]} radius={0.12} smoothness={3} position={[0, 0.28, 0]} material={f} />
      <RoundedBox args={[1.32, 0.18, 0.86]} radius={0.08} smoothness={3} position={[-0.68, 0.54, 0.06]} material={fl} />
      <RoundedBox args={[1.32, 0.18, 0.86]} radius={0.08} smoothness={3} position={[0.68, 0.54, 0.06]} material={fl} />
      <RoundedBox args={[2.8, 0.62, 0.26]} radius={0.1} smoothness={3} position={[0, 0.82, -0.42]} rotation={[-0.14, 0, 0]} material={f} />
      <RoundedBox args={[0.24, 0.5, 1.05]} radius={0.1} smoothness={3} position={[-1.42, 0.55, 0]} material={f} />
      <RoundedBox args={[0.24, 0.5, 1.05]} radius={0.1} smoothness={3} position={[1.42, 0.55, 0]} material={f} />
      <mesh position={[0, 0.07, 0]} material={darkMetalMaterial()}>
        <boxGeometry args={[2.6, 0.1, 0.9]} />
      </mesh>
      <mesh position={[0, 0.05, 0.47]} material={ledMaterial("#FFD9A0", 2.2)}>
        <boxGeometry args={[2.5, 0.02, 0.02]} />
      </mesh>
    </group>
  );
}

/** Console / kiosk (asset.model.kiosk stand-in): slender stand with a live tilted screen. */
export function Console({
  id,
  position,
  rotationDeg = 0,
  screen = "map",
  accent = "#5DC9EA",
  onActivate,
  roomIndex = 0,
}: {
  id: string;
  position: V3;
  rotationDeg?: number;
  screen?: "map" | "monitor" | "bars";
  accent?: string;
  onActivate?: () => void;
  roomIndex?: number;
}) {
  const mat = useMemo(() => {
    const m = screenMaterial(screen, accent);
    m.uniforms.uRoom.value = roomIndex;
    return m;
  }, [screen, accent, roomIndex]);
  useFrame(() => {
    const app = useApp.getState();
    const on = app.hovered === id || app.focusKey === id ? 1 : 0;
    mat.uniforms.uActive.value += (on - mat.uniforms.uActive.value) * 0.15;
    if (screen === "map") mat.uniforms.uRoom.value = Math.round(runtime.roomCoord);
  });
  const handlers = onActivate
    ? {
        onPointerOver: (e: ThreeEvent<PointerEvent>) => {
          e.stopPropagation();
          if (useApp.getState().hovered !== id) audio.tick();
          useApp.getState().set({ hovered: id });
        },
        onPointerOut: () => {
          if (useApp.getState().hovered === id) useApp.getState().set({ hovered: null });
        },
        onClick: (e: ThreeEvent<MouseEvent>) => {
          e.stopPropagation();
          onActivate();
        },
      }
    : {};
  return (
    <group position={position} rotation={[0, THREE.MathUtils.degToRad(rotationDeg), 0]}>
      <mesh material={metalMaterial()} position={[0, 0.03, 0]}>
        <cylinderGeometry args={[0.42, 0.48, 0.06, 32]} />
      </mesh>
      <mesh material={darkMetalMaterial()} position={[0, 0.55, 0]}>
        <boxGeometry args={[0.16, 1.0, 0.12]} />
      </mesh>
      <group position={[0, 1.12, 0.02]} rotation={[-0.55, 0, 0]}>
        <RoundedBox args={[0.98, 0.66, 0.06]} radius={0.03} smoothness={2} material={darkMetalMaterial()} />
        <mesh position={[0, 0, 0.032]} material={mat}>
          <planeGeometry args={[0.9, 0.58]} />
        </mesh>
        <mesh position={[0, -0.31, 0.035]} material={ledMaterial(accent, 2.2)}>
          <boxGeometry args={[0.7, 0.012, 0.01]} />
        </mesh>
        {/* hit area */}
        <mesh position={[0, 0, 0.05]} {...handlers}>
          <planeGeometry args={[1.1, 0.8]} />
          <meshBasicMaterial visible={false} />
        </mesh>
      </group>
    </group>
  );
}

/** Low metal pedestal disc with a front warm strip and an upward accent glow (design pedestal). */
export function Pedestal({ position, accent, radius = 1.1, height = 0.4 }: { position: V3; accent: string; radius?: number; height?: number }) {
  const glow = useMemo(() => ledMaterial(accent, 2.0), [accent]);
  return (
    <group position={[position[0], position[1] - height / 2, position[2]]}>
      <mesh material={darkMetalMaterial()} position={[0, height / 2, 0]}>
        <cylinderGeometry args={[radius, radius + 0.06, height, 48]} />
      </mesh>
      <mesh material={metalMaterial()} position={[0, height + 0.015, 0]}>
        <cylinderGeometry args={[radius + 0.02, radius + 0.02, 0.03, 48]} />
      </mesh>
      <mesh material={ledMaterial("#FFD9A0", 2.2)} position={[0, height * 0.5, 0]} rotation={[0, -Math.PI / 2 - 0.9, 0]}>
        <cylinderGeometry args={[radius + 0.065, radius + 0.065, 0.03, 32, 1, true, 0, 1.8]} />
      </mesh>
      <mesh material={glow} position={[0, height + 0.035, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[radius - 0.08, 0.02, 6, 64]} />
      </mesh>
    </group>
  );
}

/** Lobby planter with a small kelp bed (foreground layer). */
export function Planter({ position, count = 9, scale = 1 }: { position: V3; count?: number; scale?: number }) {
  const positions = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        const a = (i / count) * Math.PI * 2 + i;
        const r = 0.25 + ((i * 0.37) % 1) * 0.55;
        return new THREE.Vector3(Math.cos(a) * r, 0.5, Math.sin(a) * r * 0.6);
      }),
    [count],
  );
  return (
    <group position={position} scale={scale}>
      <mesh material={darkMetalMaterial()} position={[0, 0.25, 0]}>
        <cylinderGeometry args={[1.1, 1.0, 0.5, 40]} />
      </mesh>
      <mesh position={[0, 0.49, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[1.05, 40]} />
        <meshStandardMaterial color="#1a1510" roughness={1} />
      </mesh>
      <mesh material={ledMaterial("#FFD9A0", 2.0)} position={[0, 0.5, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.1, 0.015, 6, 64]} />
      </mesh>
      <Kelp positions={positions} scale={0.72} />
    </group>
  );
}
