import type * as THREE from "three";

/** Exhibit-driven effects shared between tanks, lights and creatures. */
export const fx = {
  /** anim.fraud.pulse: 0 → 6 → 1.5 (normalised /6 for shaders) */
  fraudRed: { value: 0 } as THREE.IUniform<number>,
  /** bumped on each exhibit.p02 selection to trigger anim.fraud.sharkPass */
  sharkPass: { value: 0 },
  /** 0..1 popout amount per tank id (anim.exhibit.popout); lights dim the others to 0.35 */
  popout: new Map<string, number>(),
};

/** Room-local stand for a selected exhibit: the Featured Projects medallion. */
export const exhibitFocus = { x: 0, z: 3 };
