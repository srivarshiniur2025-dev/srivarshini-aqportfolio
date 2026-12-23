"use client";

import { content, present, tankById } from "@/spec";
import { useApp } from "@/state/store";
import Jellies, { type JellyItem } from "../creatures/Jellyfish";
import { GodRays } from "../env/Ocean";
import Reef from "../env/Reef";
import { Label, Plaque, TEXT } from "../ui/Plaque";
import Tank, { RO_TANK } from "../ui/Tank";

const tech = content.technologyStack;
const TANKS = tech.categories.map((_, i) => tankById(`tank.t${i + 1}`));

/** Reference tech tanks: one hero jelly and three small jellies, sizes converted to the 0.4 m bell. */
const JELLIES: JellyItem[] = tech.categories.flatMap((cat, i) => {
  const def = TANKS[i];
  const [x, , z] = def.basePosition;
  const tank = { base: def.basePosition, radius: def.innerRadiusM, height: def.heightM };
  return [
    { home: [x, 4.6, z] as [number, number, number], scale: 0.78 / 0.4, color: cat.accent, tank, selectId: cat.id },
    ...[0, 1, 2].map((j) => ({
      home: [x + Math.sin(j * 2.3) * 0.65, 1.4 + j * 0.8, z - 0.4] as [number, number, number],
      scale: 0.22 / 0.4,
      color: cat.accent,
      tank,
    })),
  ];
});

export default function TechRoom() {
  const select = (id: string) => useApp.getState().select({ kind: "tech", id });
  return (
    <group>
      <Reef seed={71} />
      <GodRays seed={5} inside={4} />

      <Plaque id="tech.title" position={[0, 7.4, -8]} size={[8, 1.6]} variant="frost">
        <Label font="display" size={0.88} spacing={0.1} glow={0.24}>
          {tech.title}
        </Label>
      </Plaque>

      {tech.categories.map((cat, i) => {
        const def = TANKS[i];
        const [x, , z] = def.basePosition;
        return (
          <group key={cat.id}>
            <Tank def={def} kind="tech" selectId={cat.id} />
            <Plaque id={cat.id} position={[x, 2.2, z + 1.45]} size={[2.7, 1.7]} accent={cat.accent} onActivate={() => select(cat.id)}>
              {present(cat.title) && (
                <Label font="display" size={0.36} maxWidth={2.4} lineHeight={1.12} color={TEXT.primary}>
                  {cat.title}
                </Label>
              )}
            </Plaque>
          </group>
        );
      })}

      <Jellies items={JELLIES} renderOrder={RO_TANK.inside} seed={9} />
    </group>
  );
}
