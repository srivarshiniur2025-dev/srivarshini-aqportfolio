"use client";

import { useEffect, useRef, useState } from "react";
import { runtime, useApp } from "@/state/store";

interface Ripple {
  id: number;
  x: number;
  y: number;
}

/** Glass-ring cursor that lags the pointer like it is moving through water; clicks send ripples into the water shader. */
export default function Cursor() {
  const root = useRef<HTMLDivElement>(null);
  const [fine, setFine] = useState(false);
  const [ripples, setRipples] = useState<Ripple[]>([]);
  const hovered = useApp((s) => s.hovered);

  useEffect(() => {
    const mq = window.matchMedia("(pointer: fine)");
    setFine(mq.matches);
    const on = () => setFine(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle("has-cursor", fine);
    document.body.style.cursor = !fine && hovered ? "pointer" : "";
  }, [fine, hovered]);

  useEffect(() => {
    const target = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    const cur = { ...target };
    let last = performance.now();
    let raf = 0;
    let id = 0;
    const move = (e: PointerEvent) => {
      const dx = e.clientX - target.x;
      const dy = e.clientY - target.y;
      runtime.pointerVelocity = Math.min(1, Math.hypot(dx, dy) / 60);
      target.x = e.clientX;
      target.y = e.clientY;
    };
    const down = (e: PointerEvent) => {
      if ((e.target as HTMLElement).closest?.(".hud > *, .panel-wrap, .map, .loader")) return;
      runtime.ripples.push({ x: e.clientX / window.innerWidth, y: 1 - e.clientY / window.innerHeight, t: performance.now() / 1000 });
      if (runtime.ripples.length > 12) runtime.ripples.shift();
      const r = { id: ++id, x: e.clientX, y: e.clientY };
      setRipples((rs) => [...rs.slice(-4), r]);
      window.setTimeout(() => setRipples((rs) => rs.filter((q) => q.id !== r.id)), 1200);
    };
    const loop = () => {
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const k = 1 - Math.exp(-dt * 14);
      cur.x += (target.x - cur.x) * k;
      cur.y += (target.y - cur.y) * k;
      if (root.current) root.current.style.transform = `translate3d(${cur.x}px, ${cur.y}px, 0)`;
      runtime.pointerVelocity *= 0.92;
      raf = requestAnimationFrame(loop);
    };
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerdown", down, { passive: true });
    raf = requestAnimationFrame(loop);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerdown", down);
      cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <>
      {fine ? (
        <div ref={root} className={`cursor${hovered ? " hover" : ""}`} aria-hidden="true">
          <div className="cursor-ring" />
          <div className="cursor-dot" />
        </div>
      ) : null}
      {ripples.map((r) => (
        <div key={r.id} className="cursor-ripple" style={{ left: r.x, top: r.y }} aria-hidden="true" />
      ))}
    </>
  );
}
