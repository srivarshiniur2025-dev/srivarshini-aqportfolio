"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Map as MapIcon, Pause, Play, Volume2, VolumeX, Waves } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { audio } from "@/lib/audio";
import { travelToNav } from "@/lib/nav";
import { content, modes, navItems, scenes, type ModeId } from "@/spec";
import { runtime, useApp } from "@/state/store";

const SWATCH: Record<ModeId, string> = {
  "mode.day": "#5DC9EA",
  "mode.midnight": "#AE7BF2",
  "mode.abyss": "#FE4B54",
  "mode.calm": "#4FE0C0",
};

/** Buttons lean toward the cursor (≤ 6 px) like they are suspended in water. */
function Magnetic({ children, className, label, pressed, onClick, expanded }: { children: ReactNode; className?: string; label: string; pressed?: boolean; expanded?: boolean; onClick: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  const onMove = (e: React.PointerEvent) => {
    const el = ref.current;
    if (!el || useApp.getState().reducedMotion) return;
    const r = el.getBoundingClientRect();
    const dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
    const dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
    el.style.transform = `translate(${dx * 6}px, ${dy * 6}px)`;
  };
  const reset = () => {
    if (ref.current) ref.current.style.transform = "";
  };
  return (
    <button
      ref={ref}
      className={className ?? "icon-btn"}
      aria-label={label}
      aria-pressed={pressed}
      aria-expanded={expanded}
      onPointerMove={onMove}
      onPointerLeave={reset}
      onClick={() => {
        audio.tick();
        onClick();
      }}
      style={{ transition: "transform 300ms cubic-bezier(0.22,1,0.36,1), border-color 250ms, box-shadow 250ms" }}
    >
      {children}
      <span className="tip" aria-hidden="true">
        {label}
      </span>
    </button>
  );
}

function Gauge() {
  const active = useApp((s) => s.activeRoom);
  const sub = useRef<HTMLDivElement>(null);
  const readout = useRef<HTMLElement>(null);
  const [bursts, setBursts] = useState<{ id: number; x: number; y: number }[]>([]);

  useEffect(() => {
    let raf = 0;
    const loop = () => {
      if (sub.current) sub.current.style.top = `${runtime.progress * 100}%`;
      if (readout.current) readout.current.textContent = `−${Math.max(0, Math.round(2.6 - runtime.cameraPos.y))} m`;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  const ping = (e: React.MouseEvent, id: string) => {
    audio.sonar();
    const b = { id: performance.now(), x: e.clientX, y: e.clientY };
    setBursts((bs) => [...bs, b]);
    window.setTimeout(() => setBursts((bs) => bs.filter((q) => q.id !== b.id)), 1300);
    travelToNav(id);
  };

  return (
    <nav className="gauge" aria-label="Chambers">
      <div className="gauge-track" />
      <div className="gauge-ticks" />
      {navItems.map((n, i) => {
        const sc = scenes.find((s) => s.id === n.sceneId);
        return (
          <button
            key={n.id}
            className={`gauge-marker${active === i ? " active" : ""}`}
            style={{ top: `${n.scrollTo * 100}%` }}
            aria-label={`${n.label}${sc ? `, ${sc.name}` : ""}`}
            aria-current={active === i ? "location" : undefined}
            onClick={(e) => ping(e, n.id)}
          >
            <span className="dot" />
            <span className="gauge-label">
              <em>{String(i + 1).padStart(2, "0")}</em>
              {n.label}
            </span>
          </button>
        );
      })}
      <div ref={sub} className="gauge-sub" aria-hidden="true">
        <i />
      </div>
      <div className="gauge-readout" aria-hidden="true">
        Depth
        <b ref={readout}>−0 m</b>
      </div>
      {bursts.map((b) => (
        <motion.div
          key={b.id}
          className="sonar-burst"
          style={{ left: b.x, top: b.y }}
          initial={{ scale: 0.3, opacity: 0.9 }}
          animate={{ scale: 6, opacity: 0 }}
          transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1] }}
        />
      ))}
    </nav>
  );
}

export default function Hud() {
  const ready = useApp((s) => s.ready);
  const sound = useApp((s) => s.sound);
  const paused = useApp((s) => s.paused);
  const mode = useApp((s) => s.mode);
  const active = useApp((s) => s.activeRoom);
  const set = useApp((s) => s.set);
  const [menu, setMenu] = useState(false);
  const [atTop, setAtTop] = useState(true);
  const [promptGone, setPromptGone] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onScroll = () => setAtTop(runtime.targetProgress < 0.015);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!menu) return;
    const close = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenu(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setMenu(false);
    window.addEventListener("pointerdown", close);
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("pointerdown", close);
      window.removeEventListener("keydown", esc);
    };
  }, [menu]);

  const scene = scenes[active];
  const nav = navItems[active];
  const depth = scene ? Math.round(-scene.worldOrigin[1]) : 0;

  return (
    <div className="hud">
      <a className="brand" href="#hero" onClick={(e) => (e.preventDefault(), travelToNav("nav.hero"))} aria-label={`${content.owner.name}, back to the atrium`}>
        <span className="brand-mark" aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#E8B978" strokeWidth="1.4">
            <path d="M3 13c3-4 6-4 9 0s6 4 9 0" />
            <path d="M3 18c3-4 6-4 9 0s6 4 9 0" opacity="0.5" />
            <circle cx="12" cy="6" r="2.2" stroke="#7FE6FF" />
          </svg>
        </span>
        <span className="brand-text">
          <span className="brand-name">{content.owner.heroWordmark}</span>
          <span className="brand-sub">Beneath the Surface</span>
        </span>
      </a>

      <a className="recruiter-link" href="/?view=recruiter">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
          <rect x="4" y="3" width="16" height="18" rx="2" />
          <path d="M8 8h8M8 12h8M8 16h5" />
        </svg>
        Recruiter <span>&nbsp;mode</span>
      </a>

      <AnimatePresence>
        {ready && !sound && !promptGone ? (
          <motion.button
            className="sound-prompt"
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0, transition: { delay: 2.4, duration: 0.6 } }}
            exit={{ opacity: 0, y: -10 }}
            onClick={() => {
              set({ sound: true });
              setPromptGone(true);
            }}
          >
            <Volume2 size={16} /> Dive with sound
          </motion.button>
        ) : null}
      </AnimatePresence>

      <div className="room-caption" aria-live="polite">
        <span className="rule" />
        <span>
          <strong>{nav?.label}</strong>
          {scene ? ` · ${scene.name}` : ""}
          <span className="depth">{` · −${depth} m`}</span>
        </span>
        <span className="rule r" />
      </div>

      <div className="scroll-hint" style={{ opacity: ready && atTop ? 1 : 0 }} aria-hidden="true">
        Scroll to descend
        <span className="line" />
      </div>

      <Gauge />

      <div className="controls" ref={menuRef}>
        <Magnetic
          label={sound ? "Mute sound" : "Turn sound on"}
          pressed={sound}
          onClick={() => {
            set({ sound: !sound });
            setPromptGone(true);
          }}
        >
          {sound ? <Volume2 size={20} strokeWidth={1.5} /> : <VolumeX size={20} strokeWidth={1.5} />}
        </Magnetic>
        <div style={{ position: "relative" }}>
          <Magnetic label="Atmosphere" expanded={menu} onClick={() => setMenu((m) => !m)}>
            <Waves size={20} strokeWidth={1.5} />
          </Magnetic>
          <AnimatePresence>
            {menu ? (
              <motion.div
                className="mode-menu"
                role="radiogroup"
                aria-label="Atmosphere"
                initial={{ opacity: 0, y: 12, rotateX: -30 }}
                animate={{ opacity: 1, y: 0, rotateX: 0 }}
                exit={{ opacity: 0, y: 12, rotateX: -30, transition: { duration: 0.2 } }}
                transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                style={{ transformPerspective: 800, transformOrigin: "50% 100%" }}
              >
                <h3>Atmosphere</h3>
                {modes.map((m) => (
                  <button
                    key={m.id}
                    className="mode-option"
                    role="radio"
                    aria-checked={mode === m.id}
                    onClick={() => {
                      set({ mode: m.id });
                      audio.chime(m.id === "mode.abyss" ? 0.5 : m.id === "mode.midnight" ? 1.5 : 1);
                      setMenu(false);
                    }}
                  >
                    <span className="swatch" style={{ background: SWATCH[m.id], color: SWATCH[m.id] }} />
                    <span>
                      {m.label}
                      <small>{m.id === "mode.abyss" ? "Opt-in · dark and eerie" : m.id === "mode.calm" ? "Slower, no close passes" : m.id === "mode.midnight" ? "Glowing life in the dark" : "Sunlit reef"}</small>
                    </span>
                  </button>
                ))}
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>
        <Magnetic label={paused ? "Resume motion" : "Pause motion"} pressed={paused} onClick={() => set({ paused: !paused })}>
          {paused ? <Play size={20} strokeWidth={1.5} /> : <Pause size={20} strokeWidth={1.5} />}
        </Magnetic>
        <Magnetic label="Aquarium map" onClick={() => useApp.getState().select({ kind: "map", id: "map" })}>
          <MapIcon size={20} strokeWidth={1.5} />
        </Magnetic>
      </div>
    </div>
  );
}
