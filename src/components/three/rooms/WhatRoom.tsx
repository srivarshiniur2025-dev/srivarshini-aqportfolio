"use client";

import { content, present, tankById } from "@/spec";
import { useApp } from "@/state/store";
import Betta from "../creatures/Betta";
import Jellies, { type JellyItem } from "../creatures/Jellyfish";
import Mantas from "../creatures/Manta";
import Octopus from "../creatures/Octopus";
import { GodRays } from "../env/Ocean";
import Reef from "../env/Reef";
import { NeuralFilaments, Station } from "../props/Dioramas";
import { Label, Plaque, TEXT } from "../ui/Plaque";
import Tank, { RO_TANK } from "../ui/Tank";

const what = content.whatIDo;
const TANKS = what.areas.map((_, i) => tankById(`tank.w${i + 1}`));

/** Camera sits near room-local (0, 2.4, 10); exhibits turn their front toward it. */
const faceCamera = (x: number, z: number) => Math.atan2(0 - x, 10 - z);

const w1 = TANKS[0];
const W1_TANK = { base: w1.basePosition, radius: w1.innerRadiusM, height: w1.heightM };
/** Reference w1 jellies: local homes and bell sizes, converted to the 0.4 m bell. */
const W1_JELLIES: JellyItem[] = (
  [
    [0, 4.3, 0.85],
    [-0.6, 2.4, 0.35],
    [0.6, 2.9, 0.28],
    [0.3, 1.7, 0.2],
    [-0.4, 5.4, 0.22],
  ] as [number, number, number][]
).map(([dx, y, size], j) => ({
  home: [w1.basePosition[0] + dx, y, w1.basePosition[2]],
  scale: size / 0.4,
  color: j % 2 ? "#7FE6FF" : w1.accent,
  tank: W1_TANK,
  selectId: j === 0 ? what.areas[0].id : undefined,
}));

export default function WhatRoom() {
  const select = (id: string) => useApp.getState().select({ kind: "area", id });
  return (
    <group>
      <Reef seed={37} />
      <GodRays seed={3} />
      <Mantas count={2} />

      <Plaque id="what.title" position={[0, 7.4, -8]} size={[9.4, 1.4]} variant="frost">
        <Label font="display" size={0.62} spacing={0.04} glow={0.24} maxWidth={8.8}>
          {what.title}
        </Label>
      </Plaque>

      {what.areas.map((area, i) => {
        const def = TANKS[i];
        const [x, , z] = def.basePosition;
        const facing = faceCamera(x, z);
        return (
          <group key={area.id}>
            <Tank def={def} kind="area" selectId={area.id}>
              {i === 0 && <NeuralFilaments accent={def.accent} radius={def.innerRadiusM} />}
              {i === 1 && (
                <group rotation={[0, facing, 0]}>
                  <Station accent={def.accent} />
                </group>
              )}
            </Tank>
            {i === 2 && <Betta base={def.basePosition} selectId={area.id} scale={1.7} />}
            <Plaque id={area.id} position={[x, 1.15, z + 1.7]} size={[3.4, 1.5]} accent={area.accent} onActivate={() => select(area.id)}>
              {present(area.title) && (
                <Label font="display" size={0.32} maxWidth={3.1} lineHeight={1.12} color={TEXT.primary}>
                  {area.title}
                </Label>
              )}
            </Plaque>
          </group>
        );
      })}

      <Jellies items={W1_JELLIES} renderOrder={RO_TANK.inside} seed={5} />
      <Tank def={tankById("tank.w4")} kind="area" selectId={what.areas[2].id}>
        <pointLight position={[0, 3.3, 0.55]} intensity={6.5} distance={5.2} color="#FFD9A0" decay={2} />
        <group position={[0, -0.22, 0]} scale={1.5}>
          <Octopus base={[0, 0, 0]} selectId={what.areas[2].id} facing={faceCamera(tankById("tank.w4").basePosition[0], tankById("tank.w4").basePosition[2])} />
        </group>
      </Tank>
    </group>
  );
}
