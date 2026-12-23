"use client";

import { useFrame } from "@react-three/fiber";
import { useRef, type ReactNode } from "react";
import * as THREE from "three";
import { shots } from "@/spec";
import { runtime, useApp } from "@/state/store";

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / Math.max(1e-6, b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * Scroll-synced typography: copy rises out of the chamber, travels toward the camera on Z,
 * opens to a readable scale, then retracts as the visitor continues into the next tunnel.
 */
export function Emerge({ room, delay = 0, children }: { room: number; delay?: number; children: ReactNode }) {
  const group = useRef<THREE.Group>(null);
  const reduced = useApp((s) => s.reducedMotion);

  useFrame(() => {
    const g = group.current;
    if (!g) return;
    if (reduced) {
      g.position.set(0, 0, 0.4);
      g.scale.setScalar(1);
      g.visible = true;
      return;
    }
    const range = shots[room].scroll;
    const raw = (runtime.progress - range[0]) / Math.max(1e-6, range[1] - range[0]);
    const t = Math.min(1, Math.max(0, raw));
    const enter = smooth(0.02 + delay, 0.26 + delay, t);
    const exit = 1 - smooth(0.76, 0.98, t);
    const k = Math.min(enter, exit);
    g.visible = k > 0.015;
    g.position.set(0, THREE.MathUtils.lerp(-0.28, 0.08, k), THREE.MathUtils.lerp(-1.15, 0.55, k));
    g.scale.setScalar(THREE.MathUtils.lerp(0.86, 1, k));
  });

  return <group ref={group}>{children}</group>;
}
