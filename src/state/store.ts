import { create } from "zustand";
import * as THREE from "three";
import type { ModeId } from "@/spec";

export type SelectionKind = "exhibit" | "area" | "tech" | "map" | "about" | "drive";
export interface Selection {
  kind: SelectionKind;
  id: string;
  /** scroll progress when the selection was made; scrolling beyond 0.02 dismisses it */
  atProgress: number;
}

export type Quality = "high" | "medium" | "low";

interface AppState {
  ready: boolean;
  entered: boolean;
  mode: ModeId;
  sound: boolean;
  paused: boolean;
  reducedMotion: boolean;
  isMobile: boolean;
  quality: Quality;
  activeRoom: number;
  selection: Selection | null;
  hovered: string | null;
  focusKey: string | null;
  set: (p: Partial<AppState>) => void;
  select: (s: Omit<Selection, "atProgress"> | null) => void;
}

/** Per-frame values live outside React to avoid re-renders. */
export const runtime = {
  /** smoothed scroll progress 0..1 that drives the camera */
  progress: 0,
  /** raw target progress from ScrollTrigger */
  targetProgress: 0,
  /** creature clock; advances unless paused / tab hidden */
  time: 0,
  /** multiplier from atmosphere + reduced motion, blended */
  speed: 1,
  pointer: new THREE.Vector2(0, 0),
  pointerActive: false,
  pointerVelocity: 0,
  /** world-space ray under the pointer, refreshed each frame */
  ray: new THREE.Ray(new THREE.Vector3(), new THREE.Vector3(0, 0, -1)),
  cameraPos: new THREE.Vector3(0, 2.6, 12),
  /** continuous room coordinate, 0 = hero, 5 = contact; tunnels interpolate */
  roomCoord: 0,
  /** 0 = inside a room, 1 = fully inside a tunnel */
  tunnelFactor: 0,
  /** clicks produce ripples: [x, y, startTime] in screen uv */
  ripples: [] as { x: number; y: number; t: number }[],
  /** world positions of large creatures for predator avoidance / audio */
  predators: [] as THREE.Vector3[],
  whale: new THREE.Vector3(1e4, 0, 0),
  whaleCloseness: 0,
  fade: 0,
};

export const useApp = create<AppState>((set, get) => ({
  ready: false,
  entered: false,
  mode: "mode.day",
  sound: false,
  paused: false,
  reducedMotion: false,
  isMobile: false,
  quality: "high",
  activeRoom: 0,
  selection: null,
  hovered: null,
  focusKey: null,
  set: (p) => set(p),
  select: (s) => {
    if (s === null) {
      set({ selection: null });
      return;
    }
    const cur = get().selection;
    if (cur && cur.id === s.id) {
      set({ selection: null });
      return;
    }
    set({ selection: { ...s, atProgress: runtime.targetProgress } });
  },
}));
