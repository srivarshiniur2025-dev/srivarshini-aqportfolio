"use client";

import { useProgress } from "@react-three/drei";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { U } from "@/lib/atmosphere";
import { content, skipAfterSec } from "@/spec";
import { useApp } from "@/state/store";

const FAIL_AFTER_SEC = 15;
const R = 40;
const C = 2 * Math.PI * R;

/**
 * Loading experience: dark water, gold progress ring driven by real loaded bytes (plus the first rendered
 * frames), never longer than skipAfterSec; offers recruiter mode if the aquarium fails to start.
 */
export default function Loader() {
  const { progress, active } = useProgress();
  const ready = useApp((s) => s.ready);
  const [shown, setShown] = useState(0);
  const [failed, setFailed] = useState(false);
  const start = useRef(0);

  const bytes = useRef({ active, progress });
  bytes.current = { active, progress };

  useEffect(() => {
    start.current = performance.now();
    let raf = 0;
    const tick = () => {
      const el = (performance.now() - start.current) / 1000;
      // the canvas clock only advances once WebGL is drawing frames
      const rendering = U.uClock.value > 0.6;
      const { active: loading, progress: pct } = bytes.current;
      const target = rendering ? (loading ? 0.6 + 0.4 * (pct / 100) : 1) : Math.min(0.55, el / 8);
      setShown((s) => s + (target - s) * 0.08);
      if ((rendering && !loading && el > 1.4) || el > skipAfterSec) {
        useApp.getState().set({ ready: true });
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const fail = window.setTimeout(() => {
      if (U.uClock.value < 0.6) setFailed(true);
    }, FAIL_AFTER_SEC * 1000);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(fail);
    };
  }, []);

  return (
    <>
      <AnimatePresence>
        {!ready && (
          <motion.div
            className="loader"
            role="status"
            aria-live="polite"
            initial={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 1.2, ease: [0.22, 1, 0.36, 1] } }}
          >
            <div className="loader-rays" />
            <div className="loader-inner">
              <div className="loader-eyebrow">Beneath the Surface</div>
              <div className="loader-name">{content.owner.heroWordmark}</div>
              <svg className="loader-ring" viewBox="0 0 92 92" aria-hidden="true">
                <circle cx="46" cy="46" r={R} stroke="rgba(232,185,120,0.18)" />
                <circle
                  cx="46"
                  cy="46"
                  r={R}
                  stroke="#E8B978"
                  strokeDasharray={C}
                  strokeDashoffset={C * (1 - shown)}
                  strokeLinecap="round"
                  transform="rotate(-90 46 46)"
                  style={{ filter: "drop-shadow(0 0 6px rgba(255,200,130,0.6))" }}
                />
              </svg>
              <div className="loader-status">Descending · {Math.round(shown * 100)}%</div>
              <div className="loader-actions">
                <a className="pill pill-secondary" href="/?view=recruiter">
                  Recruiter mode
                </a>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {failed ? (
        <div className="loader" role="alert">
          <div className="loader-inner">
            <div className="loader-name">{content.owner.heroWordmark}</div>
            <p className="loader-status">The aquarium is taking too long to surface.</p>
            <div className="loader-actions">
              <a className="pill pill-primary" href="/?view=recruiter">
                Open recruiter mode
              </a>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
