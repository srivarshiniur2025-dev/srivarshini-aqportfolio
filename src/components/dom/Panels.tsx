"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ChevronLeft, ChevronRight, ExternalLink, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { audio } from "@/lib/audio";
import { travelToNav } from "@/lib/nav";
import { content, exhibits, navItems, present, scenes } from "@/spec";
import { useApp, type Selection } from "@/state/store";
import { panelSideFor } from "../three/CameraRig";
import { SpecIcon } from "./icons";

/** anim.panel.unfold: hinge from the top edge, rotateX -85° → 0, scaleY 0 → 1, back.out(1.2); folds back in 0.4 s. */
const unfold = {
  initial: { rotateX: -85, scaleY: 0, opacity: 0 },
  animate: { rotateX: 0, scaleY: 1, opacity: 1, transition: { duration: 0.7, delay: 0.5, ease: [0.3, 1.28, 0.55, 1] as const } },
  exit: { rotateX: -85, scaleY: 0, opacity: 0, transition: { duration: 0.4, ease: [0.55, 0, 0.75, 0.25] as const } },
};
const unfoldReduced = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: { duration: 0.3 } },
  exit: { opacity: 0, transition: { duration: 0.3 } },
};

interface PanelModel {
  eyebrow: string;
  title: string;
  icon: string;
  accent: string;
  summary: string | null;
  paragraphs?: string[];
  stack: string[];
  repoUrl: string | null;
  demoUrl: string | null;
  pending: boolean;
  siblings: string[];
}

function model(sel: Selection): PanelModel | null {
  if (sel.kind === "exhibit") {
    const p = content.projects.items.find((x) => x.id === sel.id);
    const ex = exhibits.find((x) => x.id === sel.id);
    if (!p || !ex) return null;
    return {
      eyebrow: `Exhibit ${String(p.number).padStart(2, "0")}`,
      title: p.title,
      icon: ex.icon,
      accent: ex.accent,
      summary: p.summary,
      stack: p.stack,
      repoUrl: p.repoUrl,
      demoUrl: p.demoUrl,
      pending: !present(p.summary) && !present(p.stack) && !present(p.repoUrl) && !present(p.demoUrl),
      siblings: content.projects.items.map((x) => x.id),
    };
  }
  if (sel.kind === "area") {
    const a = content.whatIDo.areas.find((x) => x.id === sel.id);
    if (!a) return null;
    return {
      eyebrow: content.whatIDo.title,
      title: a.title,
      icon: a.icon,
      accent: a.accent,
      summary: a.summary,
      stack: [],
      repoUrl: null,
      demoUrl: null,
      pending: false,
      siblings: content.whatIDo.areas.map((x) => x.id),
    };
  }
  if (sel.kind === "about") {
    const story = content.about.paragraphs.filter((line) => present(line));
    return {
      eyebrow: content.about.title,
      title: content.about.title,
      icon: "book-open",
      accent: "#7FE6FF",
      summary: content.about.subtitle,
      paragraphs: story,
      stack: [],
      repoUrl: null,
      demoUrl: null,
      pending: story.length === 0,
      siblings: [],
    };
  }
  if (sel.kind === "drive") {
    const item = content.drives.items.find((x) => x.id === sel.id);
    if (!item) return null;
    const [name, detail] = item.text.split(" — ");
    return {
      eyebrow: content.drives.title,
      title: name ?? item.text,
      icon: item.icon,
      accent: item.accent,
      summary: detail ?? item.text,
      stack: [],
      repoUrl: null,
      demoUrl: null,
      pending: false,
      siblings: content.drives.items.map((x) => x.id),
    };
  }
  if (sel.kind === "tech") {
    const c = content.technologyStack.categories.find((x) => x.id === sel.id);
    if (!c) return null;
    return {
      eyebrow: content.technologyStack.title,
      title: c.title,
      icon: c.icon,
      accent: c.accent,
      summary: null,
      stack: c.items,
      repoUrl: null,
      demoUrl: null,
      pending: !present(c.items),
      siblings: content.technologyStack.categories.map((x) => x.id),
    };
  }
  return null;
}

function InfoPanel({ sel }: { sel: Selection }) {
  const reduced = useApp((s) => s.reducedMotion);
  const m = model(sel);
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const t = window.setTimeout(() => close.current?.focus({ preventScroll: true }), 700);
    return () => window.clearTimeout(t);
  }, [sel.id]);
  if (!m) return null;
  const idx = m.siblings.indexOf(sel.id);
  const go = (d: number) => {
    const next = m.siblings[(idx + d + m.siblings.length) % m.siblings.length];
    useApp.getState().select(null);
    window.setTimeout(() => useApp.getState().select({ kind: sel.kind, id: next }), 450);
  };
  const v = reduced ? unfoldReduced : unfold;
  return (
    <div className={`panel-wrap ${panelSideFor(sel)}`}>
      <motion.section
        key={sel.id}
        className="panel"
        role="dialog"
        aria-modal="false"
        aria-labelledby="panel-title"
        style={{ ["--accent" as string]: m.accent }}
        initial={v.initial}
        animate={v.animate}
        exit={v.exit}
      >
        <button ref={close} className="panel-close" aria-label="Close" onClick={() => useApp.getState().select(null)}>
          <X size={20} strokeWidth={1.5} />
        </button>
        <div className="panel-icon">
          <SpecIcon name={m.icon} size={30} />
        </div>
        <div className="panel-eyebrow">{m.eyebrow}</div>
        <h2 id="panel-title">{m.title}</h2>
        {present(m.summary) ? <p>{m.summary}</p> : null}
        {m.paragraphs?.map((line) => (
          <p key={line}>{line}</p>
        ))}
        {present(m.stack) ? (
          <>
            {sel.kind === "tech" ? <p className="panel-kicker">Tools in this tank</p> : null}
            <ul className="chips" aria-label={sel.kind === "tech" ? "Tools" : "Technologies"}>
              {m.stack.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          </>
        ) : null}
        {m.pending ? (
          <div className="pending">
            <i aria-hidden="true" /> Details coming soon
          </div>
        ) : null}
        {present(m.repoUrl) || present(m.demoUrl) ? (
          <div className="panel-actions">
            {present(m.demoUrl) ? (
              <a className="pill pill-primary" href={m.demoUrl} target="_blank" rel="noreferrer">
                Live demo <ExternalLink size={16} />
              </a>
            ) : null}
            {present(m.repoUrl) ? (
              <a className="pill pill-secondary" href={m.repoUrl} target="_blank" rel="noreferrer">
                Repository <ExternalLink size={16} />
              </a>
            ) : null}
          </div>
        ) : null}
        {m.siblings.length > 1 ? (
          <nav className="panel-nav" aria-label="More in this chamber">
            <button onClick={() => go(-1)}>
              <ChevronLeft size={16} /> Previous
            </button>
            <button onClick={() => go(1)}>
              Next <ChevronRight size={16} />
            </button>
          </nav>
        ) : null}
      </motion.section>
    </div>
  );
}

function MapDialog() {
  const active = useApp((s) => s.activeRoom);
  const reduced = useApp((s) => s.reducedMotion);
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    first.current?.focus({ preventScroll: true });
  }, []);
  return (
    <motion.div className="map" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => useApp.getState().select(null)}>
      <motion.div
        className="map-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="map-title"
        onClick={(e) => e.stopPropagation()}
        initial={reduced ? unfoldReduced.initial : { rotateX: 70, scaleY: 0.2, opacity: 0 }}
        animate={reduced ? unfoldReduced.animate : { rotateX: 0, scaleY: 1, opacity: 1, transition: { duration: 0.7, ease: [0.3, 1.28, 0.55, 1] } }}
        exit={reduced ? unfoldReduced.exit : { rotateX: 70, scaleY: 0.2, opacity: 0, transition: { duration: 0.35 } }}
        style={{ transformPerspective: 1200 }}
      >
        <button className="panel-close" aria-label="Close map" onClick={() => useApp.getState().select(null)}>
          <X size={20} strokeWidth={1.5} />
        </button>
        <h2 id="map-title">Aquarium map</h2>
        <p>Six chambers, one descent.</p>
        <ul className="map-list">
          {navItems.map((n, i) => {
            const sc = scenes.find((s) => s.id === n.sceneId);
            const depth = sc ? Math.round(-sc.worldOrigin[1]) : 0;
            return (
              <li key={n.id}>
                <button
                  ref={i === 0 ? first : undefined}
                  aria-current={active === i ? "true" : undefined}
                  onClick={() => {
                    audio.sonar();
                    travelToNav(n.id);
                  }}
                >
                  <span className="num">{String(i + 1).padStart(2, "0")}</span>
                  <span>
                    {n.label}
                    {sc ? <small style={{ display: "block", fontSize: 13, color: "var(--text-2)" }}>{sc.name}</small> : null}
                  </span>
                  <span className="d">−{depth} m</span>
                </button>
              </li>
            );
          })}
        </ul>
      </motion.div>
    </motion.div>
  );
}

/** DOM dialogs anchored to the 3D selection; one selection at a time. */
export default function Panels() {
  const sel = useApp((s) => s.selection);
  const [announce, setAnnounce] = useState("");
  useEffect(() => {
    if (!sel) {
      setAnnounce("");
      return;
    }
    audio.chime(sel.kind === "exhibit" ? 1 : sel.kind === "tech" ? 1.25 : 0.84);
    const m = model(sel);
    setAnnounce(sel.kind === "map" ? "Aquarium map opened" : m ? `${m.eyebrow}: ${m.title} opened` : "");
  }, [sel]);

  return (
    <>
      <AnimatePresence mode="wait">{sel && sel.kind !== "map" ? <InfoPanel key={sel.id} sel={sel} /> : null}</AnimatePresence>
      <AnimatePresence>{sel?.kind === "map" ? <MapDialog key="map" /> : null}</AnimatePresence>
      <div className="sr-only" aria-live="polite">
        {announce}
      </div>
    </>
  );
}
