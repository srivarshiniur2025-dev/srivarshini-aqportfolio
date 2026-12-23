"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { navItems, scroll } from "@/spec";
import { runtime, useApp } from "@/state/store";
import { registerVeil, travelTo } from "@/lib/nav";
import Hud from "./dom/Hud";
import Loader from "./dom/Loader";
import Cursor from "./dom/Cursor";
import Panels from "./dom/Panels";
import KeyboardMirror from "./dom/KeyboardMirror";
import RecruiterView from "./dom/RecruiterView";

const Scene = dynamic(() => import("./three/Scene"), { ssr: false });

function hasWebGL() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

export default function Experience() {
  const spacer = useRef<HTMLDivElement>(null);
  const veil = useRef<HTMLDivElement>(null);
  const [webgl, setWebgl] = useState<boolean | null>(null);
  const set = useApp((s) => s.set);

  useEffect(() => {
    setWebgl(hasWebGL());
    const mqReduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const mqMobile = window.matchMedia("(max-width: 767px)");
    const apply = () => {
      const reduced = mqReduce.matches;
      set({
        reducedMotion: reduced,
        isMobile: mqMobile.matches,
        quality: mqMobile.matches ? "low" : window.innerWidth < 1200 ? "medium" : "high",
      });
      if (reduced) set({ mode: "mode.calm" });
    };
    apply();
    mqReduce.addEventListener("change", apply);
    mqMobile.addEventListener("change", apply);
    return () => {
      mqReduce.removeEventListener("change", apply);
      mqMobile.removeEventListener("change", apply);
    };
  }, [set]);

  useEffect(() => {
    if (!webgl || !spacer.current) return;
    registerVeil(veil.current);
    history.scrollRestoration = "manual";
    const syncScroll = () => {
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      runtime.targetProgress = Math.min(1, Math.max(0, window.scrollY / max));
    };
    syncScroll();
    window.addEventListener("scroll", syncScroll, { passive: true });
    window.addEventListener("resize", syncScroll);
    // deep link: #projects etc.
    const hash = window.location.hash;
    const item = navItems.find((n) => n.hash === hash);
    if (item) {
      requestAnimationFrame(() => {
        window.scrollTo({ top: item.scrollTo * (document.documentElement.scrollHeight - window.innerHeight), behavior: "instant" as ScrollBehavior });
        runtime.progress = item.scrollTo;
        runtime.targetProgress = item.scrollTo;
      });
    } else {
      window.scrollTo(0, 0);
    }
    // selection is dismissed by scrolling more than 0.02 (spec selectionRule)
    const onScroll = () => {
      const sel = useApp.getState().selection;
      if (sel && Math.abs(runtime.targetProgress - sel.atProgress) > 0.02) useApp.getState().select(null);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", syncScroll);
      window.removeEventListener("resize", syncScroll);
      window.removeEventListener("scroll", onScroll);
    };
  }, [webgl]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") useApp.getState().select(null);
      if (e.target instanceof HTMLElement && e.target.closest("input,textarea")) return;
      const idx = Number(e.key);
      if (idx >= 1 && idx <= navItems.length && !e.metaKey && !e.ctrlKey) travelTo(navItems[idx - 1].scrollTo);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (webgl === false) {
    return <RecruiterView reason="This browser cannot display the 3D aquarium, so here is the whole portfolio on one page." />;
  }

  return (
    <>
      <div className="stage" aria-hidden="true">
        {webgl ? <Scene /> : null}
      </div>
      <div ref={veil} className="fade-veil" aria-hidden="true" />
      <div ref={spacer} className="scroll-spacer" style={{ height: `${scroll.virtualHeightVh}vh` }} aria-hidden="true" />
      <Hud />
      <KeyboardMirror />
      <Panels />
      <Cursor />
      <Loader />
    </>
  );
}
