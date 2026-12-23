import * as THREE from "three";
import { scenes, shots, transitions, type Vec3 } from "@/spec";

const v = (a: Vec3) => new THREE.Vector3(a[0], a[1], a[2]);

export const easeSine = (t: number) => -(Math.cos(Math.PI * t) - 1) / 2;
export const easePow2 = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
export const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export interface Tunnel {
  id: string;
  from: number;
  to: number;
  range: [number, number];
  curve: THREE.CatmullRomCurve3;
  /** curve portion between the departing window and the arriving back wall, used for geometry */
  tubeCurve: THREE.CatmullRomCurve3;
  /** door centres in each room's local space */
  exitDoorLocal: THREE.Vector3;
  entryDoorLocal: THREE.Vector3;
  radius: number;
}

const WINDOW_Z = -10.3;
const BACK_Z = 14;

function findCrossing(curve: THREE.CatmullRomCurve3, z: number): number {
  // curve runs toward -Z; binary search the arc-length parameter where position.z == z
  let lo = 0;
  let hi = 1;
  const p = new THREE.Vector3();
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    curve.getPointAt(mid, p);
    if (p.z > z) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

export const tunnels: Tunnel[] = transitions.map((tr) => {
  const from = scenes.findIndex((s) => s.id === tr.from);
  const to = scenes.findIndex((s) => s.id === tr.to);
  const curve = new THREE.CatmullRomCurve3(tr.cameraPathWorld.map(v), false, "centripetal");
  const fromO = v(scenes[from].worldOrigin);
  const toO = v(scenes[to].worldOrigin);
  const tExit = findCrossing(curve, fromO.z + WINDOW_Z);
  const tEntry = findCrossing(curve, toO.z + BACK_Z);
  const exitW = curve.getPointAt(tExit);
  const entryW = curve.getPointAt(tEntry);
  const pts: THREE.Vector3[] = [];
  const N = 48;
  // extend slightly into each room so the tube meets the door rings
  const a = Math.max(0, tExit - 0.004);
  const b = Math.min(1, tEntry + 0.004);
  for (let i = 0; i <= N; i++) pts.push(curve.getPointAt(a + ((b - a) * i) / N));
  const tubeCurve = new THREE.CatmullRomCurve3(pts, false, "centripetal");
  return {
    id: tr.id,
    from,
    to,
    range: tr.scrollRange,
    curve,
    tubeCurve,
    exitDoorLocal: exitW.clone().sub(fromO).setX(0),
    entryDoorLocal: entryW.clone().sub(toO).setX(0),
    radius: tr.tunnelRadiusM,
  };
});

export interface RailSample {
  pos: THREE.Vector3;
  dir: THREE.Vector3;
  fov: number;
  roomCoord: number;
  /** index of the nearest room */
  room: number;
  /** subtle bank, radians, positive rolls the camera left */
  roll: number;
}

const tmpA = new THREE.Vector3();
const tmpB = new THREE.Vector3();
const tmpC = new THREE.Vector3();

/** Blend a little of the raw parameter into eased curves so the camera never fully stops at boundaries. */
const soften = (t: number, e: number) => t * 0.35 + e * 0.65;

export function sampleRail(p: number, out: RailSample): RailSample {
  p = Math.min(1, Math.max(0, p));
  // rooms: dolly from the entrance shot toward the exhibits
  for (let i = 0; i < shots.length; i++) {
    const s = shots[i];
    if (p >= s.scroll[0] && p <= s.scroll[1]) {
      const raw = (p - s.scroll[0]) / Math.max(1e-6, s.scroll[1] - s.scroll[0]);
      const t = soften(raw, easeSine(raw));
      // Hold the composed chamber view. A short ease only settles the last metre of arrival.
      const settle = t * t * (3 - 2 * t);
      out.pos.set(...s.positionStart).lerp(tmpA.set(...s.positionEnd), settle * 0.18);
      tmpB.set(...s.lookAtStart).lerp(tmpC.set(...s.lookAtEnd), settle * 0.18);
      out.dir.copy(tmpB).sub(out.pos).normalize();
      out.fov = s.fovDeg;
      out.roll = 0;
      out.roomCoord = i;
      out.room = i;
      return out;
    }
  }
  // tunnels
  for (const tn of tunnels) {
    if (p >= tn.range[0] && p <= tn.range[1]) {
      const raw = (p - tn.range[0]) / (tn.range[1] - tn.range[0]);
      const t = soften(raw, easePow2(raw));
      tn.curve.getPointAt(t, out.pos);
      const fromShot = shots[tn.from];
      const toShot = shots[tn.to];
      // direction along the tube
      tn.curve.getTangentAt(Math.min(0.999, t), tmpA).normalize();
      // gentle downward glance while descending, look-ahead smoothing
      const ahead = tn.curve.getPointAt(Math.min(1, t + 0.05), tmpB).sub(out.pos);
      if (ahead.lengthSq() > 1e-6) tmpA.lerp(ahead.normalize(), 0.5).normalize();
      const fromDir = tmpB.set(...fromShot.lookAtEnd).sub(tmpC.set(...fromShot.positionEnd)).normalize();
      const wOut = smooth(0.0, 0.28, t);
      out.dir.copy(fromDir).lerp(tmpA, wOut).normalize();
      const toDir = tmpB.set(...toShot.lookAtStart).sub(tmpC.set(...toShot.positionStart)).normalize();
      const wIn = smooth(0.72, 1.0, t);
      out.dir.lerp(toDir, wIn).normalize();
      out.fov = THREE.MathUtils.lerp(fromShot.fovDeg, toShot.fovDeg, t);
      // bank into the curve: compare heading now with the heading a little further along
      tn.curve.getTangentAt(Math.min(0.999, t + 0.04), tmpB).normalize();
      out.roll = 0;
      out.roomCoord = tn.from + t;
      out.room = t < 0.5 ? tn.from : tn.to;
      return out;
    }
  }
  const last = shots[shots.length - 1];
  out.pos.set(...last.positionEnd);
  out.dir.set(...last.lookAtEnd).sub(out.pos).normalize();
  out.fov = last.fovDeg;
  out.roll = 0;
  out.roomCoord = shots.length - 1;
  out.room = shots.length - 1;
  return out;
}

export function newRailSample(): RailSample {
  return { pos: new THREE.Vector3(), dir: new THREE.Vector3(0, 0, -1), fov: 50, roomCoord: 0, room: 0, roll: 0 };
}

export function roomCenterProgress(i: number): number {
  const s = shots[i].scroll;
  return (s[0] + s[1]) / 2;
}

/** 0 inside a room, 1 deep inside a tunnel */
export function tunnelFactor(roomCoord: number): number {
  const f = roomCoord - Math.floor(roomCoord);
  if (f === 0) return 0;
  return smooth(0.06, 0.18, f) * (1 - smooth(0.82, 0.94, f));
}

/** Exit iris of room i opens as the visitor approaches the end of the room and stays open through the tunnel. */
export function exitDoorOpen(room: number, p: number): number {
  const end = shots[room].scroll[1];
  const tn = tunnels.find((t) => t.from === room);
  if (!tn) return 0;
  return smooth(end - 0.03, end - 0.004, p) * (1 - smooth(tn.range[1] + 0.004, tn.range[1] + 0.03, p));
}

/** Entry doors of room i slide open while the visitor travels the tunnel, then seal behind them. */
export function entryDoorOpen(room: number, p: number): number {
  const start = shots[room].scroll[0];
  const tn = tunnels.find((t) => t.to === room);
  if (!tn) return 0;
  return smooth(tn.range[0] + 0.004, tn.range[0] + 0.03, p) * (1 - smooth(start + 0.006, start + 0.03, p));
}
