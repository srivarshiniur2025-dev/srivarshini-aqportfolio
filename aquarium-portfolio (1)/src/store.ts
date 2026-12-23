import { create } from 'zustand';
/** Per-frame values live here, outside React state. */
export const live = { scroll: 0, pointer: { x: 0, y: 0 }, time: 0, speed: 1, pointerActive: false, popped: null as null | { id: string; scene: string } };
export type Tier = 'desktop' | 'tablet' | 'mobile';
type S = {
  room: number; visible: number[]; selected: string | null; mode: string; paused: boolean; sound: boolean; recruiter: boolean; ready: boolean; tier: Tier; reduced: boolean;
  set: (p: Partial<S>) => void;
};
export const useStore = create<S>((set) => ({ room: 0, visible: [0], selected: null, mode: 'mode.day', paused: false, sound: false, recruiter: false, ready: false, tier: 'desktop', reduced: false, set: (p) => set(p) }));
