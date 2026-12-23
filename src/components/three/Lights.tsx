"use client";

import { useFrame } from "@react-three/fiber";
import { Environment, Lightformer } from "@react-three/drei";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { ABOUT_PEDESTALS } from "./rooms/AboutRoom";
import { scenes, tanks } from "@/spec";
import { live, U } from "@/lib/atmosphere";
import { fx } from "@/lib/fx";
import { runtime } from "@/state/store";

interface Accent {
  pos: THREE.Vector3;
  color: THREE.Color;
  intensity: number;
  distance: number;
  tankId?: string;
}

const MAX = 6;

/** Per-room accent rigs (spec accentRule: one unshadowed point light per tank, max 6 active). */
function rigFor(index: number): Accent[] {
  const o = new THREE.Vector3(...scenes[index].worldOrigin);
  const id = scenes[index].id;
  const list: Accent[] = tanks
    .filter((t) => t.sceneId === id)
    .slice(0, MAX)
    .map((t) => ({
      pos: new THREE.Vector3(t.basePosition[0], 3.2, t.basePosition[2] + 0.4).add(o),
      color: new THREE.Color(t.accent),
      intensity: 9,
      distance: 9,
      tankId: t.id,
    }));
  const warm = new THREE.Color("#FFD9A0");
  const key = new THREE.Color(scenes[index].keyLightColor);
  const add = (x: number, y: number, z: number, c: THREE.Color, i: number, d: number) =>
    list.length < MAX && list.push({ pos: new THREE.Vector3(x, y, z).add(o), color: c, intensity: i, distance: d });
  if (id === "scene.hero") {
    add(0, 6.5, -5, key, 14, 14);
    add(-9.5, 2.4, -1, warm, 6, 7);
    add(9.5, 2.4, 0.5, warm, 6, 7);
    add(0, 2.6, -4.5, new THREE.Color("#E8B978"), 6, 6);
  } else if (id === "scene.about") {
    const accents = ["#5DC9EA", "#EF74BF", "#E8B978", "#7FE6FF"];
    ABOUT_PEDESTALS.forEach(([x, z], i) => add(x, 1.8, z, new THREE.Color(accents[i]), 7, 6));
    add(0, 7, 2, key, 10, 12);
  } else if (id === "scene.contact") {
    add(0, 6, 2, key, 12, 14);
    add(-6, 2.2, 2, warm, 6, 7);
    add(6, 2.2, 2, warm, 6, 7);
    add(0, 2.6, -4, new THREE.Color("#E8B978"), 5, 6);
  }
  while (list.length < MAX) list.push({ pos: o.clone().add(new THREE.Vector3(0, -50, 0)), color: key, intensity: 0, distance: 1 });
  return list;
}

export default function Lights() {
  const rigs = useMemo(() => scenes.map((_, i) => rigFor(i)), []);
  const hemi = useRef<THREE.HemisphereLight>(null);
  const sun = useRef<THREE.DirectionalLight>(null);
  const points = useRef<(THREE.PointLight | null)[]>([]);
  const target = useMemo(() => new THREE.Object3D(), []);
  const room = useRef(-1);
  const red = useMemo(() => new THREE.Color("#FE4B54"), []);
  const tmp = useMemo(() => new THREE.Color(), []);

  useFrame(() => {
    const idx = Math.max(0, Math.min(scenes.length - 1, Math.round(runtime.roomCoord)));
    const o = scenes[idx].worldOrigin;
    const dim = 1 - 0.7 * live.horror;
    if (hemi.current) {
      hemi.current.intensity = 0.55 * dim * (1 - 0.45 * live.bio);
      hemi.current.color.set("#5DC9EA").lerp(tmp.set("#2a3fa0"), live.bio * 0.6);
    }
    if (sun.current) {
      sun.current.position.set(o[0] + 4, o[1] + 25, o[2] - 20);
      target.position.set(o[0], o[1], o[2]);
      target.updateMatrixWorld();
      sun.current.intensity = 1.6 * U.uSurface.value * (1 - 0.4 * U.uWhaleShadow.value);
    }
    const rig = rigs[idx];
    let anyPop = 0;
    for (const v of fx.popout.values()) anyPop = Math.max(anyPop, v);
    const changed = room.current !== idx;
    room.current = idx;
    rig.forEach((a, i) => {
      const l = points.current[i];
      if (!l) return;
      if (changed) {
        l.position.copy(a.pos);
        l.distance = a.distance;
      }
      let inten = a.intensity * (0.6 + 0.4 * live.emissive) * (1 + live.bio * 0.5) * (1 - 0.5 * live.horror);
      l.color.copy(a.color);
      if (a.tankId === "tank.p02") {
        const f = fx.fraudRed.value;
        l.color.lerp(red, Math.min(1, f * 1.5));
        inten += f * 6 * 6;
      }
      const pop = a.tankId ? fx.popout.get(a.tankId) ?? 0 : 0;
      inten *= 1 - Math.min(1, anyPop * 1.5) * 0.65 * (1 - pop) + pop * 0.6;
      l.intensity = inten;
    });
  });

  return (
    <>
      <hemisphereLight ref={hemi} args={["#5DC9EA", "#031221", 0.55]} />
      <directionalLight ref={sun} color="#BFE9FF" intensity={1.6} target={target} />
      <primitive object={target} />
      {Array.from({ length: MAX }, (_, i) => (
        <pointLight key={i} ref={(el) => void (points.current[i] = el)} decay={2} intensity={0} distance={8} />
      ))}
      <Environment resolution={128} frames={1} background={false}>
        <Lightformer form="rect" intensity={2.4} color="#BFE9FF" position={[0, 12, -4]} rotation={[Math.PI / 2, 0, 0]} scale={[30, 14, 1]} />
        <Lightformer form="rect" intensity={1.2} color="#5DC9EA" position={[0, 3, -18]} scale={[40, 8, 1]} />
        <Lightformer form="ring" intensity={1.6} color="#FFD9A0" position={[-10, 2, 6]} scale={4} />
        <Lightformer form="rect" intensity={0.8} color="#0B78BD" position={[14, 4, 4]} rotation={[0, -Math.PI / 2, 0]} scale={[20, 6, 1]} />
        <Lightformer form="rect" intensity={0.5} color="#E8B978" position={[0, -3, 10]} rotation={[-Math.PI / 2, 0, 0]} scale={[16, 6, 1]} />
      </Environment>
    </>
  );
}
