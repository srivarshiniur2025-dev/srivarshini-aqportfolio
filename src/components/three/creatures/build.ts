import * as THREE from "three";

/**
 * Procedural creature geometry. All bodies face -Z (spec forwardAxis) and carry:
 *  - aT: 0 at the nose → 1 at the tail tip (drives spine waves in the vertex shader)
 *  - aPart: 0 body, 1 fin membrane, 2 eye, 3 pectoral, 4 fluke/caudal
 */
export interface Builder {
  pos: number[];
  nor: number[];
  t: number[];
  part: number[];
  uv: number[];
  idx: number[];
}

export function builder(): Builder {
  return { pos: [], nor: [], t: [], part: [], uv: [], idx: [] };
}

export function finish(b: Builder, computeNormals = true) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(b.pos, 3));
  g.setAttribute("aT", new THREE.Float32BufferAttribute(b.t, 1));
  g.setAttribute("aPart", new THREE.Float32BufferAttribute(b.part, 1));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(b.uv, 2));
  g.setIndex(b.idx);
  if (computeNormals || b.nor.length === 0) g.computeVertexNormals();
  else g.setAttribute("normal", new THREE.Float32BufferAttribute(b.nor, 3));
  g.computeBoundingSphere();
  return g;
}

export interface Profile {
  /** half width (x) */
  w: (t: number) => number;
  /** half height (y) */
  h: (t: number) => number;
  /** vertical offset of the section centre */
  y?: (t: number) => number;
  /** extra belly flattening 0..1 */
  flat?: (t: number) => number;
}

/** Lofted body along -Z: z = -L/2 at t=0 (nose) to +L/2 at t=1. */
export function loft(b: Builder, L: number, prof: Profile, rings = 48, radial = 24, tStart = 0, tEnd = 1) {
  const base = b.pos.length / 3;
  for (let i = 0; i <= rings; i++) {
    const t = tStart + ((tEnd - tStart) * i) / rings;
    const z = -L / 2 + t * L;
    const w = Math.max(prof.w(t), 1e-4);
    const h = Math.max(prof.h(t), 1e-4);
    const yc = prof.y ? prof.y(t) : 0;
    const fl = prof.flat ? prof.flat(t) : 0;
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      let sy = Math.sin(a);
      if (sy < 0) sy = sy * (1 - fl * 0.45);
      const x = Math.cos(a) * w;
      const y = yc + sy * h;
      b.pos.push(x, y, z);
      b.t.push(t);
      b.part.push(0);
      b.uv.push(t, j / radial);
    }
  }
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < radial; j++) {
      const a = base + i * (radial + 1) + j;
      const c = a + radial + 1;
      b.idx.push(a, a + 1, c, a + 1, c + 1, c);
    }
  }
}

/** A flat membrane from a 2D outline (in z,y) placed at x = 0 (vertical fin) or rotated. */
export function membrane(
  b: Builder,
  outline: [number, number][],
  L: number,
  part: number,
  opts: { plane?: "zy" | "zx"; x?: number; y?: number; thickness?: number } = {},
) {
  const shape = new THREE.Shape(outline.map(([z, y]) => new THREE.Vector2(z, y)));
  const g = new THREE.ShapeGeometry(shape, 12);
  const p = g.attributes.position;
  const base = b.pos.length / 3;
  const zs = outline.map((o) => o[0]);
  const zmin = Math.min(...zs);
  const zmax = Math.max(...zs);
  const ys = outline.map((o) => o[1]);
  const ymin = Math.min(...ys);
  const ymax = Math.max(...ys);
  for (let i = 0; i < p.count; i++) {
    const z = p.getX(i);
    const yy = p.getY(i);
    if (opts.plane === "zx") b.pos.push(yy + (opts.x ?? 0), opts.y ?? 0, z);
    else b.pos.push(opts.x ?? 0, yy + (opts.y ?? 0), z);
    b.t.push(THREE.MathUtils.clamp((z + L / 2) / L, 0, 1.2));
    b.part.push(part);
    b.uv.push((z - zmin) / Math.max(1e-4, zmax - zmin), (yy - ymin) / Math.max(1e-4, ymax - ymin));
  }
  const ix = g.index!.array;
  for (let i = 0; i < ix.length; i += 3) {
    b.idx.push(base + ix[i], base + ix[i + 1], base + ix[i + 2]);
    b.idx.push(base + ix[i], base + ix[i + 2], base + ix[i + 1]);
  }
}

export function sphere(b: Builder, c: [number, number, number], r: [number, number, number], L: number, part: number, seg = 8) {
  const g = new THREE.SphereGeometry(1, seg, Math.max(4, Math.floor(seg * 0.75)));
  const p = g.attributes.position;
  const base = b.pos.length / 3;
  for (let i = 0; i < p.count; i++) {
    const z = c[2] + p.getZ(i) * r[2];
    b.pos.push(c[0] + p.getX(i) * r[0], c[1] + p.getY(i) * r[1], z);
    b.t.push(THREE.MathUtils.clamp((z + L / 2) / L, 0, 1));
    b.part.push(part);
    b.uv.push(0.5 + p.getX(i) * 0.5, 0.5 + p.getY(i) * 0.5);
  }
  const ix = g.index!.array;
  for (let i = 0; i < ix.length; i++) b.idx.push(base + ix[i]);
}

/** Generic transformed copy of a geometry into the builder. */
export function addGeometry(b: Builder, g: THREE.BufferGeometry, m: THREE.Matrix4, L: number, part: number) {
  const gg = g.index ? g : g;
  const p = gg.attributes.position;
  const uv = gg.attributes.uv;
  const base = b.pos.length / 3;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(m);
    b.pos.push(v.x, v.y, v.z);
    b.t.push(THREE.MathUtils.clamp((v.z + L / 2) / L, 0, 1.2));
    b.part.push(part);
    b.uv.push(uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0);
  }
  if (gg.index) {
    const ix = gg.index.array;
    for (let i = 0; i < ix.length; i++) b.idx.push(base + ix[i]);
  } else for (let i = 0; i < p.count; i++) b.idx.push(base + i);
}

export const sstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Reef fish: deep-bodied, forked caudal, dorsal + anal fins, pectorals and eyes. Length 1. */
export function fishGeometry(kind: "tang" | "slim" = "tang") {
  const b = builder();
  const L = 1;
  const deep = kind === "tang" ? 1 : 0.62;
  loft(
    b,
    L,
    {
      w: (t) => 0.1 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.08)), 0.7) * (1 - 0.7 * sstep(0.62, 0.95, t)) + 0.012,
      h: (t) => 0.27 * deep * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.12)), 0.72) * (1 - 0.78 * sstep(0.58, 0.9, t)) + 0.015,
      y: (t) => 0.015 * Math.sin(Math.PI * t),
    },
    28,
    14,
    0,
    0.9,
  );
  // forked caudal fin
  membrane(
    b,
    [
      [0.36, 0.0],
      [0.47, 0.06],
      [0.63, 0.2 * deep + 0.03],
      [0.56, 0.02],
      [0.55, 0.0],
      [0.56, -0.02],
      [0.63, -0.2 * deep - 0.03],
      [0.47, -0.06],
    ],
    L,
    4,
  );
  // dorsal fin
  membrane(
    b,
    [
      [-0.16, 0.2 * deep],
      [-0.05, 0.36 * deep],
      [0.18, 0.33 * deep],
      [0.36, 0.08],
      [0.28, 0.06],
      [0.05, 0.22 * deep],
    ],
    L,
    1,
  );
  // anal fin
  membrane(
    b,
    [
      [0.02, -0.2 * deep],
      [0.12, -0.32 * deep],
      [0.3, -0.26 * deep],
      [0.37, -0.07],
      [0.27, -0.06],
    ],
    L,
    1,
  );
  // pectorals
  for (const s of [-1, 1]) {
    const g = new THREE.CircleGeometry(0.07, 8);
    g.scale(1, 0.55, 1);
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(s * 0.085, -0.02, -0.12),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, s * 1.2, 0.3 * s)),
      new THREE.Vector3(1, 1, 1),
    );
    m.multiply(new THREE.Matrix4().makeTranslation(0.05, 0, 0));
    addGeometry(b, g, m, L, 3);
    const back = g.clone();
    back.rotateY(Math.PI);
    addGeometry(b, back, m, L, 3);
  }
  for (const s of [-1, 1]) sphere(b, [s * 0.072, 0.045, -0.36], [0.028, 0.032, 0.032], L, 2, 10);
  return finish(b);
}
