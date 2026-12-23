import * as THREE from "three";
import { U } from "@/lib/atmosphere";
import { NOISE } from "@/lib/glsl";
import { FOG_FRAG, FOG_FRAG_HEAD, FOG_VERT, FOG_VERT_HEAD, foggedShader } from "@/lib/materials";

/**
 * Procedural UI screens drawn in GLSL (no textures): every display inside the aquarium is alive.
 * kind: 0 career bars · 1 skills radar · 2 checklist · 3 film leader countdown · 4 desktop wallpaper
 *       5 app window · 6 navigation map · 7 transaction monitor grid
 */
export type ScreenKind = "bars" | "radar" | "check" | "leader" | "wallpaper" | "window" | "map" | "monitor";
const KIND: Record<ScreenKind, number> = { bars: 0, radar: 1, check: 2, leader: 3, wallpaper: 4, window: 5, map: 6, monitor: 7 };

const FRAG = /* glsl */ `
  uniform float uKind; uniform vec3 uAccent; uniform float uTime; uniform float uActive; uniform float uEmissive; uniform float uHorror;
  uniform float uAlpha; uniform float uRoom; uniform float uSeed;
  varying vec2 vUv;
  ${NOISE}
  ${FOG_FRAG_HEAD}
  float box(vec2 p, vec2 b) { vec2 d = abs(p) - b; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
  float line(float d, float w) { return 1.0 - smoothstep(w, w + 0.006, abs(d)); }
  void main() {
    vec2 uv = vUv; vec3 c = vec3(0.0); float a = 0.0;
    vec3 acc = uAccent; float t = uTime;
    float frame = line(box(uv - 0.5, vec2(0.47, 0.45)), 0.004);
    if (uKind < 0.5) {
      // career: rising bars + trend line
      float i = floor(uv.x * 7.0); float fx = fract(uv.x * 7.0);
      float h = 0.2 + 0.1 * i + 0.08 * sin(t * 0.8 + i * 1.7);
      float bar = step(0.2, fx) * step(fx, 0.8) * step(0.1, uv.y) * step(uv.y, 0.1 + h * 0.85);
      c = acc * bar * 0.9; a = bar * 0.6;
      float tl = line(uv.y - (0.15 + uv.x * 0.7 + 0.04 * sin(uv.x * 9.0 + t)), 0.006);
      c += vec3(1.0) * tl; a = max(a, tl);
    } else if (uKind < 1.5) {
      // skills radar
      vec2 p = (uv - 0.5) * 2.0; float r = length(p); float ang = atan(p.y, p.x);
      float rings = line(fract(r * 3.0) - 0.5, 0.02) * step(r, 1.0) * 0.4;
      float spokes = line(sin(ang * 3.0), 0.02) * step(r, 1.0) * 0.3;
      float shape = 0.55 + 0.25 * sin(ang * 3.0 + 1.0) + 0.12 * sin(ang * 5.0 + t * 0.6);
      float fill = step(r, shape) * 0.45; float edge = line(r - shape, 0.012);
      float sweep = smoothstep(0.4, 0.0, mod(ang - t * 1.2, 6.2831)) * step(r, 1.0) * 0.5;
      c = acc * (rings + spokes + fill + sweep) + vec3(1.0) * edge; a = clamp(rings + spokes + fill + edge + sweep, 0.0, 1.0);
    } else if (uKind < 2.5) {
      // checklist rows ticking off
      float row = floor(uv.y * 5.0); float fy = fract(uv.y * 5.0);
      float done = step(row, mod(floor(t * 0.7), 6.0) - 1.0);
      vec2 bp = vec2(uv.x - 0.14, fy - 0.5);
      float boxL = line(box(bp * vec2(1.0, 0.2), vec2(0.035, 0.035)), 0.006);
      float tick = done * line(abs(bp.x + 0.01) - (bp.y * 0.2 + 0.01), 0.01) * step(abs(bp.x), 0.04) * step(abs(bp.y), 0.25);
      float text = step(0.26, uv.x) * step(uv.x, 0.3 + 0.55 * fract(sin(row * 12.9) * 43.0)) * step(abs(fy - 0.5), 0.08);
      c = acc * (boxL + tick * 1.5) + vec3(0.8, 0.9, 1.0) * text * (0.35 + 0.4 * done); a = clamp(boxL + tick + text * 0.6, 0.0, 1.0);
    } else if (uKind < 3.5) {
      // film leader countdown
      vec2 p = (uv - 0.5) * vec2(1.6, 1.0); float r = length(p); float ang = atan(p.x, p.y);
      float sw = mod(t * 6.2831 / 1.0, 6.2831);
      float wedge = step(mod(ang + 3.1416, 6.2831), sw) * step(r, 0.42);
      float circ = line(r - 0.42, 0.008) + line(r - 0.33, 0.006);
      float crs = (line(p.x, 0.004) + line(p.y, 0.004)) * step(r, 0.48);
      vec3 base = vec3(0.86, 0.82, 0.74) * (0.65 + 0.1 * snoise(vec3(uv * 40.0, floor(t * 12.0))));
      c = mix(base, base * 0.55, wedge) - vec3(circ + crs) * 0.6;
      c *= 0.85 + 0.15 * step(0.5, fract(t * 12.0));
      a = 1.0;
    } else if (uKind < 4.5) {
      // desktop wallpaper: soft ocean waves
      float w = sin(uv.x * 6.0 + t * 0.4 + sin(uv.y * 4.0) * 1.5) * 0.5 + 0.5;
      c = mix(vec3(0.02, 0.12, 0.3), acc * 0.9, uv.y * 0.8 + w * 0.25);
      c += vec3(0.6, 0.85, 1.0) * line(uv.y - 0.35 - 0.08 * sin(uv.x * 7.0 + t * 0.5), 0.003) * 0.6;
      a = 1.0;
    } else if (uKind < 5.5) {
      // app window: title bar + content blocks
      float bar = step(0.86, uv.y);
      float dots = 0.0;
      for (int k = 0; k < 3; k++) dots += 1.0 - smoothstep(0.018, 0.024, length(uv - vec2(0.06 + float(k) * 0.05, 0.93)));
      float blocks = step(0.08, uv.x) * step(uv.x, 0.92) * step(0.1, uv.y) * step(uv.y, 0.78) * step(0.35, fract(uv.y * 6.0 + uSeed)) * step(fract(uv.y * 6.0 + uSeed), 0.75) * step(uv.x, 0.3 + 0.6 * fract(sin(floor(uv.y * 6.0 + uSeed) * 7.1) * 91.0));
      c = vec3(0.04, 0.09, 0.16) + acc * bar * 0.55 + vec3(1.0, 0.5, 0.45) * dots + vec3(0.75, 0.88, 1.0) * blocks * 0.35;
      a = 0.92;
    } else if (uKind < 6.5) {
      // navigation map: descending chain of rooms + sonar sweep
      vec2 p = uv;
      c = vec3(0.01, 0.06, 0.1);
      float grid = (line(fract(p.x * 10.0) - 0.5, 0.02) + line(fract(p.y * 10.0) - 0.5, 0.02)) * 0.06;
      c += acc * grid;
      for (int k = 0; k < 6; k++) {
        float fk = float(k);
        vec2 q = vec2(0.15 + fk * 0.14, 0.82 - fk * 0.13);
        float d = length(p - q);
        float isRoom = abs(fk - uRoom) < 0.5 ? 1.0 : 0.0;
        c += mix(acc, vec3(1.0, 0.85, 0.55), isRoom) * (1.0 - smoothstep(0.02, 0.03, d)) * (0.8 + isRoom * (0.6 + 0.4 * sin(t * 4.0)));
        if (k < 5) {
          vec2 q2 = vec2(0.15 + (fk + 1.0) * 0.14, 0.82 - (fk + 1.0) * 0.13);
          vec2 pa = p - q, ba = q2 - q; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
          c += acc * line(length(pa - ba * h), 0.004) * 0.6;
        }
      }
      vec2 sc = p - vec2(0.15 + uRoom * 0.14, 0.82 - uRoom * 0.13);
      float sr = fract(t * 0.5) * 0.5;
      c += acc * line(length(sc) - sr, 0.004) * (1.0 - sr * 2.0);
      a = 1.0;
    } else {
      // transaction monitor: scrolling grid + red anomaly flashes
      vec2 p = uv;
      float grid = (line(fract(p.x * 12.0) - 0.5, 0.03) + line(fract(p.y * 8.0) - 0.5, 0.03)) * 0.08;
      float flow = line(p.y - 0.5 - 0.18 * sin(p.x * 14.0 - t * 2.0) * sin(p.x * 3.0 + t * 0.3), 0.006);
      float spike = step(0.94, fract(sin(floor(p.x * 24.0 - t * 2.0) * 17.3) * 43.0)) * step(abs(p.y - 0.5), 0.35) * line(fract(p.x * 24.0 - t * 2.0) - 0.5, 0.06);
      c = acc * 0.4 * grid + vec3(0.36, 0.79, 0.92) * flow + vec3(0.996, 0.294, 0.329) * spike * (0.6 + uActive);
      a = clamp(grid * 3.0 + flow + spike, 0.0, 1.0) * 0.9 + 0.08;
    }
    c += acc * frame * 0.6 * step(uKind, 2.5);
    float glow = (0.75 + 0.25 * uEmissive) * (1.0 + uActive * 0.5) * (1.0 - uHorror * 0.4);
    gl_FragColor = vec4(c * glow * 1.4, a * uAlpha);
    ${FOG_FRAG}
  }
`;

const VERT = /* glsl */ `
  varying vec2 vUv;
  ${FOG_VERT_HEAD}
  void main() { vUv = uv; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition; ${FOG_VERT} }
`;

export function screenMaterial(kind: ScreenKind, accent = "#5DC9EA", opts: { alpha?: number; seed?: number; additive?: boolean } = {}) {
  return foggedShader({
    uniforms: {
      uKind: { value: KIND[kind] },
      uAccent: { value: new THREE.Color(accent) },
      uTime: U.uClock,
      uActive: { value: 0 },
      uAlpha: { value: opts.alpha ?? 1 },
      uRoom: { value: 0 },
      uSeed: { value: opts.seed ?? 0 },
      uEmissive: U.uEmissive,
      uHorror: U.uHorror,
    },
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: opts.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
}

const glowCache = new Map<string, THREE.MeshStandardMaterial>();
/** Emissive-ish standard material for small glowing parts (shared per colour/intensity). */
export function glowMaterial(color: string, intensity = 1.5) {
  const key = color + intensity;
  let m = glowCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: intensity, roughness: 0.4, metalness: 0.1 });
    glowCache.set(key, m);
  }
  return m;
}
