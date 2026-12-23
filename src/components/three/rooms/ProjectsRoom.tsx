"use client";

import { useMemo } from "react";
import * as THREE from "three";
import { U } from "@/lib/atmosphere";
import { fx } from "@/lib/fx";
import { FOG_FRAG, FOG_FRAG_HEAD, FOG_VERT, FOG_VERT_HEAD, foggedShader } from "@/lib/materials";
import { content, exhibits, present, tankById } from "@/spec";
import { useApp } from "@/state/store";
import FishSchool, { FISH_VARIANTS, type SchoolDef } from "../creatures/FishSchool";
import { SharkPatrol, TankShark } from "../creatures/Shark";
import { GodRays } from "../env/Ocean";
import Reef from "../env/Reef";
import { goldMaterial } from "../arch/glass";
import { BrainDiorama, CinemaDiorama, DancerDiorama, FraudDiorama, HabitatsDiorama } from "../props/Dioramas";
import { Console } from "../props/Furniture";
import { Label, Plaque, TEXT } from "../ui/Plaque";
import Tank from "../ui/Tank";

const projects = content.projects;

/** Spec cap / console rotations (deg) — every exhibit turns toward the hall's centre. */
const FACING = [62, 37.2, 12.4, -12.4, -37.2];
/** Reference cap offsets from each tank, so resting plaques sit in front of the glass. */
const CAPS: [number, number][] = [
  [1.65, 0.88],
  [1.13, 1.49],
  [0.4, 1.83],
  [-0.4, 1.83],
  [-1.13, 1.49],
];
const CONSOLES: [number, number][] = [
  [-7.57, -1.02],
  [-5.19, -3.83],
  [-1.84, -5.38],
  [1.84, -5.38],
  [5.19, -3.83],
  [7.57, -1.02],
];
const SCHOOLS: SchoolDef[] = [
  { variant: FISH_VARIANTS.blueTang, size: 0.34, count: 50 },
  { variant: FISH_VARIANTS.chromis, size: 0.2, count: 70 },
];
const FISH_MIN: [number, number, number] = [-40, -2, -45];
const FISH_MAX: [number, number, number] = [40, 14, -12];

function Diorama({ id, accent }: { id: string; accent: string }) {
  switch (id) {
    case "exhibit.p01":
      return <BrainDiorama id={id} accent={accent} />;
    case "exhibit.p02":
      return (
        <>
          <TankShark red={fx.fraudRed} passToken={fx.sharkPass} />
          <FraudDiorama id={id} accent={accent} />
        </>
      );
    case "exhibit.p03":
      return <DancerDiorama id={id} />;
    case "exhibit.p04":
      return <CinemaDiorama id={id} />;
    default:
      return <HabitatsDiorama accent={accent} />;
  }
}

/** object.medallion: gold floor ring with the hall title, breathing glow (anim.medallion.glow). */
function Medallion() {
  const glow = useMemo(
    () =>
      foggedShader({
        uniforms: { uTime: U.uClock, uEmissive: U.uEmissive, uColor: { value: new THREE.Color("#E8B978") } },
        vertexShader: `varying vec2 vUv; ${FOG_VERT_HEAD} void main(){ vUv = uv; vec4 mvPosition = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mvPosition; ${FOG_VERT} }`,
        fragmentShader: `uniform float uTime; uniform float uEmissive; uniform vec3 uColor; varying vec2 vUv; ${FOG_FRAG_HEAD}
          void main(){
            vec2 p = vUv - 0.5; float r = length(p) * 2.0; float a = atan(p.y, p.x);
            float ring = smoothstep(0.02, 0.0, abs(r - 0.86)) + smoothstep(0.015, 0.0, abs(r - 0.72)) * 0.6;
            float ticks = step(0.92, fract(a * 6.0 / 3.14159)) * smoothstep(0.03, 0.0, abs(r - 0.79));
            float halo = exp(-pow((r - 0.86) * 9.0, 2.0)) * 0.35;
            float breath = 0.75 + 0.25 * sin(uTime * 0.9);
            float sweep = smoothstep(0.25, 0.0, abs(mod(a - uTime * 0.25 + 3.14159, 6.28318) - 3.14159)) * smoothstep(0.1, 0.0, abs(r - 0.86));
            gl_FragColor = vec4(uColor * (ring + ticks + halo + sweep * 1.5) * breath * uEmissive * 1.6, 1.0);
            ${FOG_FRAG}
          }`,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [],
  );
  return (
    <group position={[0, 0.03, 3]} rotation={[-Math.PI / 2, 0, 0]}>
      <mesh material={goldMaterial()}>
        <ringGeometry args={[3, 3.15, 128]} />
      </mesh>
      <mesh material={glow} position={[0, 0, 0.005]} renderOrder={2}>
        <planeGeometry args={[7.2, 7.2]} />
      </mesh>
      <Label font="display" size={0.58} spacing={0.04} position={[0, 0.4, 0.01]} glow={0.25}>
        {projects.title}
      </Label>
      {present(projects.subtitle) && (
        <Label font="display" size={0.15} color={TEXT.secondary} position={[0, -0.4, 0.01]} maxWidth={5.4}>
          {projects.subtitle}
        </Label>
      )}
    </group>
  );
}

export default function ProjectsRoom() {
  const select = (id: string) => useApp.getState().select({ kind: "exhibit", id });
  return (
    <group>
      <Reef seed={53} />
      <GodRays seed={4} />
      <FishSchool schools={SCHOOLS} min={FISH_MIN} max={FISH_MAX} seed={4} />
      <SharkPatrol count={3} seed={3} />
      <Medallion />

      {projects.items.map((item, i) => {
        const ex = exhibits.find((e) => e.id === item.id);
        if (!ex) return null;
        const def = tankById(ex.tankId);
        const rot = THREE.MathUtils.degToRad(FACING[i] ?? 0);
        const [capX, capZ] = CAPS[i] ?? [0, 1.6];
        const [cx, cz] = CONSOLES[i] ?? [0, -4];
        return (
          <group key={item.id}>
            <Tank def={def} kind="exhibit" selectId={item.id} popout>
              <group rotation={[0, rot, 0]} scale={1.12}>
                <Diorama id={item.id} accent={ex.accent} />
              </group>
              <Plaque id={item.id} position={[capX, 6.45, capZ]} rotation={[0, rot, 0]} size={[3.35, 1.55]} accent={ex.accent} onActivate={() => select(item.id)}>
                <Label font="ui" size={0.2} spacing={0.12} color={TEXT.gold} position={[0, 0.36, 0]}>
                  {`EXHIBIT ${String(item.number).padStart(2, "0")}`}
                </Label>
                <Label font="display" size={0.34} maxWidth={3.0} lineHeight={1.12} position={[0, -0.2, 0]}>
                  {item.title}
                </Label>
              </Plaque>
            </Tank>
            <Console
              id={`console.${item.id}`}
              position={[cx, 0, cz]}
              rotationDeg={FACING[i] ?? 0}
              screen={i === 1 ? "monitor" : "bars"}
              accent={ex.accent}
              onActivate={() => select(item.id)}
            />
          </group>
        );
      })}
    </group>
  );
}
