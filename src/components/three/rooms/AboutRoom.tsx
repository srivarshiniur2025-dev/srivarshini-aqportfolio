"use client";

import { content, present } from "@/spec";
import { useApp } from "@/state/store";
import Clownfish from "../creatures/Clownfish";
import FishSchool, { FISH_VARIANTS, type SchoolDef } from "../creatures/FishSchool";
import Mantas from "../creatures/Manta";
import Turtles from "../creatures/Turtle";
import { GodRays } from "../env/Ocean";
import Reef, { type HeroCoral } from "../env/Reef";
import { Pedestal, Planter } from "../props/Furniture";
import { Label, Plaque, TEXT } from "../ui/Plaque";

const about = content.about;
const drives = content.drives;

/** Reference about arc, with the four supplied drive cards kept off the centre line. */
export const ABOUT_PEDESTALS: [number, number][] = [
  [-7.2, -4.7],
  [-3.6, -5.5],
  [3.6, -5.5],
  [7.2, -4.7],
];
const CORAL_TYPES = [0, 3, 4, 5];
const HEROES: HeroCoral[] = ABOUT_PEDESTALS.flatMap(([x, z], i) => [
  { position: [x, 0.62, z], color: drives.items[i]?.accent ?? "#FF8A5B", scale: 1.55, type: CORAL_TYPES[i] },
  { position: [x - 0.42, 0.58, z + 0.28], color: drives.items[i]?.accent ?? "#FF8A5B", scale: 1.0, type: 0 },
  { position: [x + 0.38, 0.58, z - 0.22], color: "#FDDE67", scale: 0.85, type: 2 },
]);
const SCHOOLS: SchoolDef[] = [
  { variant: FISH_VARIANTS.anthias, size: 0.22, count: 70 },
  { variant: FISH_VARIANTS.yellowTang, size: 0.32, count: 40 },
  { variant: FISH_VARIANTS.chromis, size: 0.2, count: 60 },
];
const FISH_MIN: [number, number, number] = [-40, -2, -45];
const FISH_MAX: [number, number, number] = [40, 14, -11.5];

function driveName(text: string) {
  return text.split(" — ")[0] ?? text;
}

export default function AboutRoom() {
  return (
    <group>
      <Reef seed={23} heroes={HEROES} />
      <GodRays seed={2} />
      <FishSchool schools={SCHOOLS} min={FISH_MIN} max={FISH_MAX} seed={2} />
      <Clownfish />
      <Mantas count={1} />
      <Turtles count={2} />

      <Plaque id="about.title" position={[0, 7.15, -6]} size={[8.6, 2.5]} variant="frost" tab onActivate={() => useApp.getState().select({ kind: "about", id: "about.title" })}>
        <Label font="display" size={0.78} spacing={0.04} position={[0, 0.42, 0]} glow={0.2}>
          {about.title}
        </Label>
        {present(about.subtitle) && (
          <Label font="display" size={0.32} color={TEXT.primary} position={[0, -0.5, 0]} maxWidth={7.8} lineHeight={1.12}>
            {about.subtitle}
          </Label>
        )}
      </Plaque>

      {ABOUT_PEDESTALS.map(([x, z], i) => {
        const item = drives.items[i];
        return <Pedestal key={i} position={[x, 0.2, z]} accent={item?.accent ?? "#E8B978"} radius={1.25} />;
      })}

      {drives.items.map((item, i) => {
        const [x, z] = ABOUT_PEDESTALS[i] ?? [0, -5];
        return (
          <Plaque key={item.id} id={item.id} position={[x, 2.8, z]} size={[2.6, 3]} variant="frost" accent={item.accent} tab onActivate={() => useApp.getState().select({ kind: "drive", id: item.id })}>
            <Label font="display" size={0.36} maxWidth={2.2} lineHeight={1.12}>
              {driveName(item.text)}
            </Label>
          </Plaque>
        );
      })}

      <Planter position={[-11.2, 0, 5.5]} scale={1.35} />
      <Planter position={[11.2, 0, 5.2]} scale={1.25} />
    </group>
  );
}
