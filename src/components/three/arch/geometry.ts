import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export const ROOM = {
  halfW: 14,
  backZ: 14,
  windowR: 30,
  windowZ: -10.3,
  windowArcDeg: 56,
  height: 9.4,
  domeR: 11.5,
  domeH: 3.5,
  domeZ: 2,
  ceilY: 9.3,
};
export const WINDOW_CENTER_Z = ROOM.windowZ + ROOM.windowR;

/** z of the curved window at a given x (room local) */
export function windowZAt(x: number) {
  return WINDOW_CENTER_Z - Math.sqrt(ROOM.windowR * ROOM.windowR - x * x);
}

/** Room outline as a Shape in (x, -z) coordinates. */
export function roomShape(inset = 0) {
  const s = new THREE.Shape();
  const hw = ROOM.halfW - inset;
  const bz = ROOM.backZ - inset;
  s.moveTo(-hw, -bz);
  s.lineTo(hw, -bz);
  const steps = 48;
  for (let i = 0; i <= steps; i++) {
    const x = hw - (2 * hw * i) / steps;
    s.lineTo(x, -(windowZAt(x) + inset));
  }
  s.lineTo(-hw, -bz);
  return s;
}

export function ribbon(points: THREE.Vector3[], width: number, closed = false, samples = 120) {
  const curve = new THREE.CatmullRomCurve3(points, closed, "centripetal");
  const pos: number[] = [];
  const idx: number[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  const t = new THREE.Vector3();
  const side = new THREE.Vector3();
  const p = new THREE.Vector3();
  for (let i = 0; i <= samples; i++) {
    const u = i / samples;
    curve.getPointAt(u, p);
    curve.getTangentAt(u, t);
    side.crossVectors(up, t).normalize().multiplyScalar(width / 2);
    pos.push(p.x - side.x, p.y, p.z - side.z, p.x + side.x, p.y, p.z + side.z);
    if (i < samples) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function arcPoints(radius: number, centerZ: number, y: number, arcDeg: number, n = 40) {
  const pts: THREE.Vector3[] = [];
  const a = THREE.MathUtils.degToRad(arcDeg) / 2;
  for (let i = 0; i <= n; i++) {
    const th = -a + (2 * a * i) / n;
    pts.push(new THREE.Vector3(radius * Math.sin(th), y, centerZ - radius * Math.cos(th)));
  }
  return pts;
}

export function tube(points: THREE.Vector3[], r: number, seg = 64, radial = 8) {
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, false, "centripetal"), seg, r, radial, false);
}

export function box(w: number, h: number, d: number, x: number, y: number, z: number, ry = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (ry) g.rotateY(ry);
  g.translate(x, y, z);
  return g;
}

export function merge(geos: THREE.BufferGeometry[]) {
  const clean = geos.map((g) => {
    const n = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(n.attributes)) if (k !== "position" && k !== "normal") n.deleteAttribute(k);
    if (!n.attributes.normal) n.computeVertexNormals();
    return n;
  });
  return mergeGeometries(clean, false)!;
}

/** The architectural frame (metal) of a room: window rails & mullions, wall posts, dome ribs, rings. */
export function roomFrameGeometry() {
  const parts: THREE.BufferGeometry[] = [];
  const R = ROOM.windowR;
  parts.push(tube(arcPoints(R - 0.05, WINDOW_CENTER_Z, 9.2, ROOM.windowArcDeg + 0.5), 0.14));
  parts.push(tube(arcPoints(R - 0.05, WINDOW_CENTER_Z, 0.05, ROOM.windowArcDeg + 0.5), 0.12));
  for (const deg of [-28, -19, -9.6, 9.6, 19, 28]) {
    const th = THREE.MathUtils.degToRad(deg);
    const x = (R - 0.08) * Math.sin(th);
    const z = WINDOW_CENTER_Z - (R - 0.08) * Math.cos(th);
    parts.push(box(0.16, 9.3, 0.22, x, 4.6, z, -th));
  }
  for (const s of [-1, 1]) {
    for (const z of [-1.6, 3.6, 8.8, 14]) parts.push(box(0.2, 9.3, 0.16, s * (ROOM.halfW - 0.05), 4.6, z));
    parts.push(box(0.16, 0.16, 21, s * (ROOM.halfW - 0.05), 9.2, 3.6));
  }
  for (const x of [-10.5, -6, 6, 10.5]) parts.push(box(0.16, 9.3, 0.2, x, 4.6, ROOM.backZ - 0.05));
  parts.push(box(28, 0.16, 0.16, 0, 9.2, ROOM.backZ - 0.05));
  // dome ribs
  const cy = ROOM.ceilY;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const pts: THREE.Vector3[] = [];
    for (let k = 0; k <= 16; k++) {
      const r = 1.9 + ((ROOM.domeR - 1.9) * k) / 16;
      const y = cy + ROOM.domeH * Math.sqrt(Math.max(0, 1 - (r / ROOM.domeR) ** 2));
      pts.push(new THREE.Vector3(Math.cos(a) * r, y, ROOM.domeZ + Math.sin(a) * r));
    }
    parts.push(tube(pts, 0.07, 24, 6));
  }
  const ring = (r: number, y: number, t: number) => {
    const g = new THREE.TorusGeometry(r, t, 8, 96);
    g.rotateX(Math.PI / 2);
    g.translate(0, y, ROOM.domeZ);
    return g;
  };
  parts.push(ring(ROOM.domeR, cy, 0.16));
  parts.push(ring(1.9, cy + ROOM.domeH * Math.sqrt(1 - (1.9 / ROOM.domeR) ** 2), 0.12));
  return merge(parts);
}

/** Warm LED strips: floor light paths, window base, ceiling ring. */
export function roomLedGeometry() {
  const parts: THREE.BufferGeometry[] = [];
  const pts = [
    [-10, 0.012, 12],
    [-2, 0.012, 6],
    [4, 0.012, 1],
    [0, 0.012, -7],
  ].map((p) => new THREE.Vector3(p[0], p[1], p[2]));
  parts.push(ribbon(pts, 0.06));
  parts.push(ribbon(pts.map((p) => new THREE.Vector3(-p.x, p.y, p.z)), 0.06));
  parts.push(ribbon(arcPoints(ROOM.windowR - 0.5, WINDOW_CENTER_Z, 0.014, ROOM.windowArcDeg - 1, 60), 0.05, false, 160));
  const g = new THREE.TorusGeometry(ROOM.domeR - 0.25, 0.035, 6, 128);
  g.rotateX(Math.PI / 2);
  g.translate(0, ROOM.ceilY - 0.12, ROOM.domeZ);
  parts.push(g);
  for (const s of [-1, 1]) parts.push(box(0.05, 0.02, 20.6, s * (ROOM.halfW - 0.45), 0.012, 3.6));
  return merge(parts);
}
