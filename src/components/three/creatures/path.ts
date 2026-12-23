import * as THREE from "three";
import type { Vec3 } from "@/spec";

/** Closed centripetal Catmull-Rom path follower with curvature-based banking. */
export class PathFollower {
  curve: THREE.CatmullRomCurve3;
  cycle: number;
  phase: number;
  maxRoll: number;
  roll = 0;
  private length: number;
  private a = new THREE.Vector3();
  private o = new THREE.Vector3();
  private t1 = new THREE.Vector3();
  private t2 = new THREE.Vector3();
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private up = new THREE.Vector3(0, 1, 0);
  private fwd = new THREE.Vector3(0, 0, -1);

  constructor(points: Vec3[], cycleSec: number, phase = 0, maxRollDeg = 12, closed = true) {
    this.curve = new THREE.CatmullRomCurve3(
      points.map((p) => new THREE.Vector3(...p)),
      closed,
      "centripetal",
    );
    this.length = this.curve.getLength();
    this.cycle = cycleSec;
    this.phase = phase;
    this.maxRoll = THREE.MathUtils.degToRad(maxRollDeg);
  }

  u(time: number) {
    const v = time / this.cycle + this.phase;
    return v - Math.floor(v);
  }

  /** Writes position and orientation (local -Z forward) at path parameter u. */
  poseAt(u: number, dt: number, pos: THREE.Vector3, quat: THREE.Quaternion, offset?: (u: number, out: THREE.Vector3) => void) {
    const du = 0.003;
    const u2 = (u + du) % 1;
    this.curve.getPointAt(u, pos);
    this.curve.getPointAt(u2, this.a);
    if (offset) {
      offset(u, this.o);
      pos.add(this.o);
      offset(u2, this.o);
      this.a.add(this.o);
    }
    this.curve.getTangentAt(u, this.t1);
    this.curve.getTangentAt((u + du * 4) % 1, this.t2);
    const curv = this.t1.cross(this.t2).y / (du * 4 * this.length + 1e-6);
    const target = THREE.MathUtils.clamp(-curv * 18, -1, 1) * this.maxRoll;
    this.roll += (target - this.roll) * Math.min(1, dt * 0.8);
    if (this.a.distanceToSquared(pos) < 1e-8) this.a.z -= 0.01;
    this.m.lookAt(pos, this.a, this.up);
    quat.setFromRotationMatrix(this.m);
    this.q.setFromAxisAngle(this.fwd, this.roll);
    quat.multiply(this.q);
    return curv;
  }

  pose(time: number, dt: number, pos: THREE.Vector3, quat: THREE.Quaternion, offset?: (u: number, out: THREE.Vector3) => void) {
    return this.poseAt(this.u(time), dt, pos, quat, offset);
  }
}

/** Piecewise-smooth interpolation of [t, value] control points. */
export function curve1(points: [number, number][]) {
  return (t: number) => {
    if (t <= points[0][0]) return points[0][1];
    for (let i = 0; i < points.length - 1; i++) {
      const [t0, v0] = points[i];
      const [t1, v1] = points[i + 1];
      if (t <= t1) {
        const f = (t - t0) / (t1 - t0);
        const s = f * f * (3 - 2 * f);
        return v0 + (v1 - v0) * s;
      }
    }
    return points[points.length - 1][1];
  };
}
