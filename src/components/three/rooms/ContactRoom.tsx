"use client";

import { content, present } from "@/spec";
import Jellies, { type JellyItem } from "../creatures/Jellyfish";
import { SharkPatrol } from "../creatures/Shark";
import Turtles from "../creatures/Turtle";
import Whale from "../creatures/Whale";
import { GodRays, RO_OUTSIDE } from "../env/Ocean";
import Reef from "../env/Reef";
import { Sofa } from "../props/Furniture";
import { Icon3D, Label, Plaque, TEXT } from "../ui/Plaque";

const contact = content.contact;

/** Open-water jellies drifting past the observatory window. */
const JELLIES: JellyItem[] = [
  { home: [-9, 7, -19], scale: 1.6, color: "#AE7BF2" },
  { home: [7, 10, -24], scale: 2.1, color: "#7FE6FF" },
  { home: [15, 5.5, -17], scale: 1.3, color: "#EF74BF" },
];
const LINK_ICONS: Record<string, string> = { "link.github": "code", "link.linkedin": "users", "link.email": "app-window", "link.resume": "book-open" };

export default function ContactRoom() {
  const links = contact.links.filter((l) => present(l.url));
  const span = (links.length - 1) * 1.3;
  return (
    <group>
      <Reef seed={97} />
      <GodRays seed={6} />
      <Whale phase={0.21} shadow={false} stayClose />
      <SharkPatrol count={2} seed={11} />
      <Jellies items={JELLIES} seed={13} renderOrder={RO_OUTSIDE} />
      <Turtles count={1} />

      <Plaque id="contact.message" position={[0, 5, -7]} size={[10, 3.6]} variant="frost">
        {present(contact.headline) && (
          <Label font="display" size={0.5} position={[0, 0.76, 0]} maxWidth={9.2} glow={0.15}>
            {contact.headline}
          </Label>
        )}
        {present(contact.body) && (
          <Label font="body" size={0.3} color={TEXT.cool} position={[0, -0.38, 0]} maxWidth={8.6} lineHeight={1.25}>
            {contact.body}
          </Label>
        )}
      </Plaque>

      {links.map((l, i) => (
        <Plaque
          key={l.id}
          id={l.id}
          position={[-span / 2 + i * 1.3, 2.2, -6]}
          size={[1.15, 1.15]}
          accent="#7FE6FF"
          onActivate={() => window.open(l.url as string, l.url?.startsWith("mailto:") ? "_self" : "_blank", "noopener")}
        >
          <Icon3D name={LINK_ICONS[l.id] ?? "app-window"} size={0.38} position={[0, 0.12, 0]} />
          <Label font="ui" size={0.16} spacing={0.04} position={[0, -0.34, 0]} color={TEXT.cool}>
            {l.label}
          </Label>
        </Plaque>
      ))}

      {present(contact.credit) && (
        <Label font="ui" size={0.2} spacing={0.06} color={TEXT.cool} position={[0, 1.15, -6.4]}>
          {contact.credit}
        </Label>
      )}

      <Sofa position={[-8.1, 0, 2.4]} rotationDeg={32} />
      <Sofa position={[8.1, 0, 2.4]} rotationDeg={-32} />
    </group>
  );
}
