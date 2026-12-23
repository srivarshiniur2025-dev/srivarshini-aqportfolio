import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

function paint(g: THREE.BufferGeometry, top: string, belly = top, split = 0) {
  const p = g.attributes.position, col = new Float32Array(p.count * 3), a = new THREE.Color(top), b = new THREE.Color(belly), t = new THREE.Color();
  for (let i = 0; i < p.count; i++) { t.copy(b).lerp(a, THREE.MathUtils.smoothstep(p.getY(i), split - 0.25, split + 0.25)); t.toArray(col, i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g;
}
function merge(parts: THREE.BufferGeometry[]) {
  const g = mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)))!; g.computeVertexNormals(); return g;
}
/** Body of revolution along +Z (head at +Z). profile: [z, radius]. */
function body(profile: [number, number][], sx: number, sy: number, seg = 28) {
  const curve = new THREE.SplineCurve(profile.map(([z, r]) => new THREE.Vector2(r, z)));
  const g = new THREE.LatheGeometry(curve.getPoints(48).map((v) => new THREE.Vector2(Math.max(0.001, v.x), v.y)), seg);
  g.rotateX(Math.PI / 2); g.scale(sx, sy, 1); return g;
}
/** Flat fin from an outline in (x, z); plane 'v' stands it upright in (y, z). */
function fin(pts: [number, number][], thick: number, plane: 'h' | 'v' = 'h') {
  const s = new THREE.Shape(); s.moveTo(pts[0][0], pts[0][1]); s.splineThru(pts.slice(1).map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false, curveSegments: 16 });
  g.translate(0, 0, -thick / 2);
  if (plane === 'h') g.rotateX(Math.PI / 2); else g.rotateY(-Math.PI / 2);
  return g;
}

export function whaleGeometry() {
  const c = '#2a5978', belly = '#9fc4d4';
  const parts = [paint(body([[-7, 0.05], [-6, 0.28], [-4, 0.65], [-1, 1.55], [2, 1.85], [4.5, 1.45], [6.3, 0.85], [7, 0.02]], 1, 0.88, 36), c, belly, -0.35)];
  for (const s of [1, -1]) {
    const f = fin([[0, 0], [s * 1.6, -0.3], [s * 3.6, -2.1], [s * 4.4, -3.5], [s * 3.2, -3.0], [s * 1.2, -1.4], [0, -1.0], [0, 0]], 0.16);
    f.rotateZ(-s * 0.3); f.translate(s * 1.35, -0.7, 2.8); parts.push(paint(f, '#2f6484'));
    const t = fin([[0, 0], [s * 1.4, -0.3], [s * 2.8, -1.5], [s * 1.5, -1.35], [0, -1.0], [0, 0]], 0.14); t.translate(0, 0, -6.6); parts.push(paint(t, c));
  }
  const d = fin([[0.6, 0], [0, 0.55], [-0.8, 0]], 0.12, 'v'); d.translate(0, 1.2, -2.6); parts.push(paint(d, c));
  return merge(parts);
}
export function sharkGeometry() {
  const c = '#66818f', belly = '#d7e4ea';
  const parts = [paint(body([[-1.1, 0.02], [-0.8, 0.09], [-0.2, 0.25], [0.35, 0.28], [0.8, 0.17], [1.1, 0.01]], 0.85, 1, 24), c, belly, -0.05)];
  const add = (g: THREE.BufferGeometry, x: number, y: number, z: number) => { g.translate(x, y, z); parts.push(paint(g, c)); };
  add(fin([[0.25, 0], [-0.1, 0.45], [-0.28, 0.5], [-0.2, 0]], 0.03, 'v'), 0, 0.23, 0.1);
  add(fin([[0, 0], [-0.3, 0.55], [-0.45, 0.6], [-0.22, 0.05], [-0.32, -0.32], [0, 0]], 0.03, 'v'), 0, 0, -0.95);
  for (const s of [1, -1]) { const f = fin([[0, 0], [s * 0.6, -0.35], [s * 0.65, -0.45], [0, -0.3], [0, 0]], 0.03); f.rotateZ(-s * 0.35); add(f, s * 0.2, -0.1, 0.4); }
  return merge(parts);
}
export function fishGeometry() {
  const parts = [paint(body([[-0.35, 0.02], [-0.15, 0.11], [0.1, 0.2], [0.35, 0.11], [0.5, 0.005]], 0.4, 1, 10), '#ffffff')];
  const t = fin([[0, 0], [-0.22, 0.2], [-0.16, 0], [-0.22, -0.2], [0, 0]], 0.012, 'v'); t.translate(0, 0, -0.32); parts.push(paint(t, '#ffffff'));
  const d = fin([[0.15, 0], [-0.12, 0.13], [-0.15, 0]], 0.012, 'v'); d.translate(0, 0.17, 0); parts.push(paint(d, '#ffffff'));
  return merge(parts);
}
export function bettaGeometry() {
  const parts = [paint(body([[-0.25, 0.04], [0, 0.15], [0.25, 0.18], [0.45, 0.1], [0.55, 0.005]], 0.55, 1, 18), '#6a63d8', '#b58bf0')];
  const tail = fin([[0, 0.08], [-0.45, 0.6], [-0.85, 0.45], [-0.75, 0], [-0.95, -0.55], [-0.4, -0.6], [0, -0.08]], 0.008, 'v'); tail.translate(0, 0, -0.2); parts.push(paint(tail, '#ef74bf', '#8a6cf0'));
  const top = fin([[0.25, 0], [-0.15, 0.42], [-0.55, 0.35], [-0.2, 0]], 0.008, 'v'); top.translate(0, 0.13, 0); parts.push(paint(top, '#ef74bf'));
  const bot = fin([[0.2, 0], [-0.1, -0.5], [-0.5, -0.4], [-0.2, 0]], 0.008, 'v'); bot.translate(0, -0.12, 0); parts.push(paint(bot, '#8a6cf0'));
  return merge(parts);
}
export function mantaGeometry() {
  const g = new THREE.PlaneGeometry(2, 2, 40, 14); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i), v = p.getY(i), a = Math.abs(u);
    const front = 1.0 - 1.15 * a ** 1.5, back = -0.8 + 0.55 * a ** 0.6;
    const z = back + ((v + 1) / 2) * Math.max(0.02, front - back);
    p.setXYZ(i, u * 2.25, 0.22 * (1 - a) ** 3 * (1 - v * v), z);
  }
  const tail = new THREE.CylinderGeometry(0.01, 0.05, 2, 6, 8); tail.rotateX(Math.PI / 2); tail.translate(0, 0, -1.7);
  g.computeVertexNormals();
  return merge([paint(g, '#1d4262'), paint(tail, '#1d4262')]);
}

export type Swim = { uTime: { value: number }; uAmp: { value: number }; uFreq: { value: number } };
/** Standard material with a travelling body wave added in the vertex shader. */
export function swimMaterial(kind: 'vertical' | 'lateral' | 'wing' | 'flow', amp: number, k: number, length: number, extra: THREE.MeshStandardMaterialParameters = {}) {
  const u: Swim = { uTime: { value: 0 }, uAmp: { value: amp }, uFreq: { value: 1 } };
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.1, side: THREE.DoubleSide, ...extra });
  const phase = 'float ph = 0.0;\n#ifdef USE_INSTANCING\n ph = instanceMatrix[3].x*1.7 + float(gl_InstanceID)*2.39;\n#endif\n';
  const wave = {
    vertical: `float t = clamp(0.5 - position.z/${length.toFixed(2)},0.0,1.0); transformed.y += sin(uTime*uFreq + position.z*${k.toFixed(3)})*uAmp*t*t;`,
    lateral: `float t = clamp(0.5 - position.z/${length.toFixed(2)},0.0,1.0); transformed.x += sin(uTime*uFreq + ph + position.z*${k.toFixed(3)})*uAmp*(0.15+t*t);`,
    wing: `float s = abs(position.x)/${(length / 2).toFixed(2)}; transformed.y += sin(uTime*uFreq - s*1.05)*uAmp*(0.1+s*s);`,
    flow: `float t = clamp(-position.z+abs(position.y)*0.6,0.0,1.4); transformed.x += sin(uTime*uFreq + position.z*${k.toFixed(3)} + position.y*3.0)*uAmp*t;`,
  }[kind];
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = 'uniform float uTime; uniform float uAmp; uniform float uFreq;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + phase + wave);
  };
  m.customProgramCacheKey = () => `${kind}-${k}-${length}`;
  return { material: m, uniforms: u };
}
