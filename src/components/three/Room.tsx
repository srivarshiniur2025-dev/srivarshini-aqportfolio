"use client";

import { useFrame, type RootState } from "@react-three/fiber";
import { createContext, useContext, useMemo, useRef, type ReactNode } from "react";
import * as THREE from "three";
import { scenes } from "@/spec";
import { runtime } from "@/state/store";

export interface RoomCtx {
  index: number;
  origin: THREE.Vector3;
  visible: { current: boolean };
  /** camera is inside this room (not travelling a tunnel) */
  active: { current: boolean };
}

const Ctx = createContext<RoomCtx | null>(null);

export function useRoom(): RoomCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error("useRoom outside <Room>");
  return c;
}

/** useFrame that only runs while the room is on screen. Time never depends on it (spec: creature clock). */
export function useRoomFrame(cb: (state: RootState, dt: number) => void, priority?: number) {
  const room = useRoom();
  useFrame((s, d) => {
    if (room.visible.current) cb(s, Math.min(d, 0.05));
  }, priority);
}

/** Converts a world-space ray into the room's local space. */
export function localRay(room: RoomCtx, out: THREE.Ray) {
  out.origin.copy(runtime.ray.origin).sub(room.origin);
  out.direction.copy(runtime.ray.direction);
  return out;
}

export default function Room({ index, children }: { index: number; children: ReactNode }) {
  const group = useRef<THREE.Group>(null);
  const ctx = useMemo<RoomCtx>(
    () => ({
      index,
      origin: new THREE.Vector3(...scenes[index].worldOrigin),
      visible: { current: index === 0 },
      active: { current: index === 0 },
    }),
    [index],
  );

  useFrame(() => {
    const rc = runtime.roomCoord;
    const vis = rc > index - 0.72 && rc < index + 0.55;
    ctx.visible.current = vis;
    ctx.active.current = Math.abs(rc - index) < 0.2;
    if (group.current && group.current.visible !== vis) group.current.visible = vis;
  }, -1);

  return (
    <Ctx.Provider value={ctx}>
      <group ref={group} position={ctx.origin} name={scenes[index].id}>
        {children}
      </group>
    </Ctx.Provider>
  );
}
