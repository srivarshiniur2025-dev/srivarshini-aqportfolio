"use client";

import { travelToNav, travelToRoom } from "@/lib/nav";
import { content, present } from "@/spec";
import { useApp, type SelectionKind } from "@/state/store";

interface Target {
  key: string;
  room: number;
  label: string;
  run: () => void;
}

const select = (kind: SelectionKind, id: string) => () => useApp.getState().select({ kind, id });

const TARGETS: Target[] = [
  { key: "hero.ctaEnter", room: 0, label: content.hero.primaryCta.label, run: () => travelToNav(content.hero.primaryCta.action) },
  { key: "hero.ctaConnect", room: 0, label: content.hero.secondaryCta.label, run: () => travelToNav(content.hero.secondaryCta.action) },
  { key: "hero.kiosk", room: 0, label: "Open the aquarium map", run: select("map", "map") },
  { key: "about.title", room: 1, label: content.about.title, run: select("about", "about.title") },
  ...content.drives.items.map((d) => ({ key: d.id, room: 1, label: d.text.split(" — ")[0] ?? d.text, run: select("drive", d.id) })),
  ...content.whatIDo.areas.map((a) => ({ key: a.id, room: 2, label: a.title, run: select("area", a.id) })),
  ...content.projects.items.map((p) => ({ key: p.id, room: 3, label: `Exhibit ${String(p.number).padStart(2, "0")}: ${p.title}`, run: select("exhibit", p.id) })),
  ...content.technologyStack.categories.map((c) => ({ key: c.id, room: 4, label: c.title, run: select("tech", c.id) })),
  ...content.contact.links
    .filter((l) => present(l.url))
    .map((l) => ({ key: l.id, room: 5, label: l.label, run: () => window.open(l.url as string, "_blank", "noopener") })),
];

/**
 * Keyboard access to the 3D aquarium: each interactive object has an invisible button that becomes a
 * visible caption chip on focus; focusing it glides the camera to its chamber and highlights the object.
 */
export default function KeyboardMirror() {
  return (
    <div aria-label="Aquarium exhibits">
      {TARGETS.map((t) => (
        <button
          key={t.key}
          className="sr-focusable"
          onFocus={() => {
            useApp.getState().set({ focusKey: t.key });
            if (useApp.getState().activeRoom !== t.room) travelToRoom(t.room);
          }}
          onBlur={() => {
            if (useApp.getState().focusKey === t.key) useApp.getState().set({ focusKey: null });
          }}
          onClick={t.run}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}
