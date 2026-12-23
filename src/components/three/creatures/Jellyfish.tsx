"use client";

import { useMemo } from "react";
import * as THREE from "three";
import { U } from "@/lib/atmosphere";
import { FOG_FRAG, FOG_FRAG_HEAD, FOG_VERT, FOG_VERT_HEAD, foggedShader } from "@/lib/materials";
import { NOISE } from "@/lib/glsl";
import { runtime, useApp } from "@/state/store";
import { localRay, useRoom, useRoomFrame } from "../Room";

export interface JellyItem {
  home: [number, number, number];
  /** bell radius multiplier (1 = 0.4 m) */
  scale: number;
  color: string;
  /** clamp inside a cylinder tank (room-local base centre, inner radius, height) */
  tank?: { base: [number, number, number]; radius: number; height: number };
  /** selection id that makes this jelly approach the glass (tank hero jellies) */
  selectId?: string;
}

const PULSE_GLSL = /* glsl */ `
  float contraction(float p) {
    return p < 0.35 ? smoothstep(0.0, 0.35, p) : 1.0 - smoothstep(0.35, 1.0, p);
  }
`;

const BELL_VERT = /* glsl */ `
  attribute vec3 aColor; attribute float aPulse; attribute float aGlow; attribute float aSeed;
  uniform float uTime;
  varying vec3 vColor; varying float vA; varying float vAng; varying float vFres; varying float vC; varying float vGlow; varying vec3 vLocal;
  ${FOG_VERT_HEAD}
  ${PULSE_GLSL}
  void main() {
    float c = contraction(aPulse);
    vec3 p = position;
    float a = uv.y;
    float ang = atan(p.z, p.x);
    float r = length(p.xz);
    float rs = mix(1.0, 0.78, c * smoothstep(0.0, 0.75, a));
    r *= rs * (1.0 + 0.04 * cos(ang * 16.0) * smoothstep(0.82, 1.0, a));
    p.xz = r > 1e-4 ? normalize(p.xz) * r : p.xz;
    p.y *= mix(1.0, 1.18, c);
    p.y += sin(ang * 3.0 + uTime * 1.3 + aSeed * 6.0) * 0.03 * a * a;
    vec4 wp = instanceMatrix * vec4(p, 1.0);
    vec4 mvPosition = modelViewMatrix * wp;
    vec3 n = normalize(normalMatrix * mat3(instanceMatrix) * normal);
    vFres = 1.0 - abs(dot(n, normalize(-mvPosition.xyz)));
    vColor = aColor; vA = a; vAng = ang; vC = c; vGlow = aGlow; vLocal = p;
    gl_Position = projectionMatrix * mvPosition;
    ${FOG_VERT}
  }
`;

const BELL_FRAG = /* glsl */ `
  uniform float uTime; uniform float uEmissive; uniform float uHorror; uniform float uBio;
  varying vec3 vColor; varying float vA; varying float vAng; varying float vFres; varying float vC; varying float vGlow; varying vec3 vLocal;
  ${FOG_FRAG_HEAD}
  ${NOISE}
  void main() {
    float fres = pow(vFres, 1.6);
    float canals = smoothstep(0.92, 1.0, cos(vAng * 8.0)) * smoothstep(0.1, 0.5, vA) * 0.6;
    float ring = smoothstep(0.06, 0.0, abs(vA - 0.62)) * 0.4;
    // four horseshoe gonads around the apex
    float lobe = cos(vAng * 4.0);
    float gon = smoothstep(0.55, 0.9, lobe) * smoothstep(0.08, 0.2, vA) * smoothstep(0.48, 0.3, vA);
    gon *= 0.7 + 0.3 * snoise(vec3(vLocal * 9.0) + uTime * 0.2);
    float rimDots = smoothstep(0.88, 1.0, vA) * smoothstep(0.6, 1.0, cos(vAng * 32.0));
    float pulseGlow = mix(0.6, 1.4, vC);
    float glow = mix(pulseGlow, 2.6, vGlow);
    vec3 pale = vec3(0.62, 0.85, 0.91);
    vec3 col = mix(vColor, pale, uHorror * 0.8);
    float e = 0.1 + fres * 1.1 + canals + ring + gon * 1.1 + rimDots * 1.6;
    vec3 rgb = col * e * glow * (0.55 + 0.45 * uEmissive) * (1.0 + uBio * 0.6);
    float alpha = clamp(0.12 + fres * 0.55 + gon * 0.3 + rimDots * 0.4, 0.0, 1.0);
    gl_FragColor = vec4(rgb, alpha);
    ${FOG_FRAG}
    gl_FragColor.rgb *= alpha;
  }
`;

const TENT_VERT = /* glsl */ `
  attribute vec3 aColor; attribute float aPulse; attribute float aGlow; attribute float aSeed; attribute vec3 aVel;
  // packed to stay under the vertex attribute limit: (arc position s, ribbon side, anchor angle, kind)
  attribute vec4 aTent; attribute float aLen;
  #define aS aTent.x
  #define aSide aTent.y
  #define aAng aTent.z
  #define aKind aTent.w
  uniform float uTime;
  varying vec3 vColor; varying float vS; varying float vSide; varying float vKind; varying float vGlow; varying float vC;
  ${FOG_VERT_HEAD}
  ${PULSE_GLSL}
  vec3 tentacle(float s) {
    float c = contraction(aPulse);
    // contraction lag along the tentacle
    float cl = contraction(fract(aPulse - s * 0.18));
    float oral = step(0.5, aKind);
    float rimR = mix(0.96, 0.16, oral) * mix(1.0, 0.78, c);
    vec3 anchor = vec3(cos(aAng) * rimR, mix(-0.04, 0.12, oral) * mix(1.0, 1.18, c), sin(aAng) * rimR);
    vec3 p = anchor;
    float len = aLen;
    p.y -= s * len * mix(1.0, 0.9, cl);
    float ph = uTime * 6.2831 / 6.4 + aSeed * 6.0 + aAng * 2.0;
    float sway = s * len * 0.12;
    p.x += sin(ph - s * 5.0) * sway + sin(ph * 2.3 - s * 11.0) * sway * 0.25;
    p.z += cos(ph * 0.8 - s * 4.0 + 1.3) * sway;
    // the pulse flares tentacles outward, then they trail inward
    vec2 out2 = normalize(anchor.xz + 1e-4);
    p.xz += out2 * (cl * 0.22 - 0.08) * s * (1.0 - s * 0.5) * (1.0 - oral * 0.6);
    // oral arms spiral gently
    if (oral > 0.5) {
      float tw = s * 2.5 + uTime * 0.2;
      p.xz += vec2(cos(aAng + tw), sin(aAng + tw)) * 0.08 * s;
    }
    // drag: trail opposite the jelly's velocity (instance space)
    p -= aVel * s * s * 2.2;
    return p;
  }
  void main() {
    vec3 p = tentacle(aS);
    vec3 p2 = tentacle(min(1.0, aS + 0.04));
    vec3 p0 = tentacle(max(0.0, aS - 0.04));
    vec4 mv = modelViewMatrix * instanceMatrix * vec4(p, 1.0);
    vec4 mv2 = modelViewMatrix * instanceMatrix * vec4(p2, 1.0);
    vec4 mv0 = modelViewMatrix * instanceMatrix * vec4(p0, 1.0);
    vec3 tng = normalize(mv2.xyz - mv0.xyz + 1e-5);
    vec3 side = normalize(cross(tng, normalize(-mv.xyz)));
    float scl = length(instanceMatrix[0].xyz);
    float oral = step(0.5, aKind);
    float w = mix(0.012 * (1.0 - aS * 0.7), 0.075 * (1.0 - aS * 0.65) * (0.75 + 0.25 * sin(aS * 40.0 + aSeed * 9.0)), oral);
    vec4 mvPosition = mv;
    mvPosition.xyz += side * aSide * w * scl;
    vColor = aColor; vS = aS; vSide = aSide; vKind = aKind; vGlow = aGlow; vC = contraction(aPulse);
    gl_Position = projectionMatrix * mvPosition;
    ${FOG_VERT}
  }
`;

const TENT_FRAG = /* glsl */ `
  uniform float uEmissive; uniform float uHorror; uniform float uBio;
  varying vec3 vColor; varying float vS; varying float vSide; varying float vKind; varying float vGlow; varying float vC;
  ${FOG_FRAG_HEAD}
  void main() {
    float edge = 1.0 - smoothstep(0.2, 1.0, abs(vSide));
    float fade = pow(1.0 - vS, 0.8);
    float oral = step(0.5, vKind);
    float frill = oral * (0.6 + 0.4 * abs(vSide));
    vec3 pale = vec3(0.62, 0.85, 0.91);
    vec3 col = mix(vColor, pale, uHorror * 0.8);
    float glow = mix(mix(0.6, 1.4, vC), 2.6, vGlow);
    float a = edge * fade * mix(0.55, 0.38 + frill * 0.3, oral);
    vec3 rgb = col * (0.5 + frill) * glow * (0.55 + 0.45 * uEmissive) * (1.0 + uBio * 0.6);
    gl_FragColor = vec4(rgb, a);
    ${FOG_FRAG}
    gl_FragColor.rgb *= a;
  }
`;

const MARGINAL = 14;
const ORAL = 4;
const SEG = 18;

function bellGeometry() {
  const pts: THREE.Vector2[] = [];
  const N = 20;
  for (let i = 0; i <= N; i++) {
    const a = i / N;
    const th = a * (Math.PI / 2) * 1.08;
    pts.push(new THREE.Vector2(Math.max(0.002, Math.sin(th)), Math.cos(th) * 0.66 - 0.02));
  }
  return new THREE.LatheGeometry(pts, 48);
}

function tentacleGeometry() {
  const tent: number[] = [];
  const len: number[] = [];
  const pos: number[] = [];
  const idx: number[] = [];
  const add = (a: number, k: number, l: number) => {
    const base = len.length;
    for (let i = 0; i <= SEG; i++) {
      for (const sd of [-1, 1]) {
        tent.push(i / SEG, sd, a, k);
        len.push(l);
        pos.push(0, 0, 0);
      }
    }
    for (let i = 0; i < SEG; i++) {
      const a0 = base + i * 2;
      idx.push(a0, a0 + 1, a0 + 2, a0 + 1, a0 + 3, a0 + 2);
    }
  };
  for (let i = 0; i < MARGINAL; i++) add((i / MARGINAL) * Math.PI * 2 + 0.1, 0, 2.6 + ((i * 7) % 5) * 0.35);
  for (let i = 0; i < ORAL; i++) add((i / ORAL) * Math.PI * 2 + Math.PI / 4, 1, 1.5 + (i % 2) * 0.3);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("aTent", new THREE.Float32BufferAttribute(tent, 4));
  g.setAttribute("aLen", new THREE.Float32BufferAttribute(len, 1));
  g.setIndex(idx);
  return g;
}

let shared: { bell: THREE.BufferGeometry; tent: THREE.BufferGeometry } | null = null;

/**
 * Instanced jellyfish (spec species.jellyfish): power2 bell contraction, glow synced to the pulse,
 * camera-facing tentacle ribbons that lag the pulse and trail the drift, curl-noise drift around home.
 */
export default function Jellies({ items, renderOrder = 0, seed = 1 }: { items: JellyItem[]; renderOrder?: number; seed?: number }) {
  const room = useRoom();
  const n = items.length;

  const sim = useMemo(() => {
    if (!shared) shared = { bell: bellGeometry(), tent: tentacleGeometry() };
    const color = new Float32Array(n * 3);
    const pulse = new Float32Array(n);
    const glow = new Float32Array(n);
    const sd = new Float32Array(n);
    const vel = new Float32Array(n * 3);
    const c = new THREE.Color();
    items.forEach((it, i) => {
      c.set(it.color);
      color.set([c.r, c.g, c.b], i * 3);
      pulse[i] = (i * 0.618 + seed * 0.37) % 1;
      sd[i] = (i * 0.7548 + seed * 0.13) % 1;
    });
    const aColor = new THREE.InstancedBufferAttribute(color, 3);
    const aPulse = new THREE.InstancedBufferAttribute(pulse, 1).setUsage(THREE.DynamicDrawUsage);
    const aGlow = new THREE.InstancedBufferAttribute(glow, 1).setUsage(THREE.DynamicDrawUsage);
    const aSeed = new THREE.InstancedBufferAttribute(sd, 1);
    const aVel = new THREE.InstancedBufferAttribute(vel, 3).setUsage(THREE.DynamicDrawUsage);
    const bellGeo = shared.bell.clone();
    const tentGeo = shared.tent.clone();
    for (const g of [bellGeo, tentGeo]) {
      g.setAttribute("aColor", aColor);
      g.setAttribute("aPulse", aPulse);
      g.setAttribute("aGlow", aGlow);
      g.setAttribute("aSeed", aSeed);
    }
    tentGeo.setAttribute("aVel", aVel);
    const uniforms = () => ({ uTime: U.uTime, uEmissive: U.uEmissive, uHorror: U.uHorror, uBio: U.uBio });
    const common = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
    const bellMat = foggedShader({ ...common, uniforms: uniforms(), vertexShader: BELL_VERT, fragmentShader: BELL_FRAG, side: THREE.DoubleSide });
    const tentMat = foggedShader({ ...common, uniforms: uniforms(), vertexShader: TENT_VERT, fragmentShader: TENT_FRAG, side: THREE.DoubleSide });
    const bells = new THREE.InstancedMesh(bellGeo, bellMat, n);
    const tents = new THREE.InstancedMesh(tentGeo, tentMat, n);
    tents.instanceMatrix = bells.instanceMatrix;
    bells.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (const m of [bells, tents]) {
      m.frustumCulled = false;
      m.renderOrder = renderOrder;
    }
    const state = items.map((it, i) => ({
      pos: new THREE.Vector3(...it.home),
      vel: new THREE.Vector3(),
      sel: 0,
      room: 0,
      freqJ: 0.9 + ((i * 0.37) % 0.2),
      yaw: i * 1.3,
    }));
    return { bells, tents, aPulse, aGlow, aVel, pulse, glow, vel, state };
  }, [items, n, renderOrder, seed]);

  const tmp = useMemo(
    () => ({
      m: new THREE.Matrix4(),
      q: new THREE.Quaternion(),
      e: new THREE.Euler(),
      s: new THREE.Vector3(),
      target: new THREE.Vector3(),
      ray: new THREE.Ray(),
      cp: new THREE.Vector3(),
      cam: new THREE.Vector3(),
      inv: new THREE.Quaternion(),
      v: new THREE.Vector3(),
    }),
    [],
  );

  useRoomFrame((_, dt) => {
    const t = runtime.time;
    const sp = runtime.speed;
    const app = useApp.getState();
    const calm = app.mode === "mode.calm";
    const abyss = app.mode === "mode.abyss";
    const selId = app.selection?.id;
    tmp.cam.copy(runtime.cameraPos).sub(room.origin);
    if (runtime.pointerActive) localRay(room, tmp.ray);
    let selected = -1;
    items.forEach((it, i) => {
      if (it.selectId && it.selectId === selId) selected = i;
    });
    items.forEach((it, i) => {
      const st = sim.state[i];
      const isSel = i === selected;
      st.sel += ((isSel ? 1 : 0) - st.sel) * Math.min(1, dt * (isSel ? 1.6 : 1));
      const freq = (1 / 3.2) * (calm ? 0.7 : 1) * (isSel ? 0.85 : 1) * st.freqJ;
      sim.pulse[i] = (sim.pulse[i] + dt * sp * freq) % 1;
      sim.glow[i] = st.sel;
      const p = sim.pulse[i];
      // drift around home: buoyant bob + slow wander
      const seedA = i * 1.7 + 0.3;
      tmp.target.set(
        it.home[0] + Math.sin(t * 0.08 * 6.283 * 0.5 + seedA) * 0.35,
        it.home[1] + Math.sin(t * 0.08 * 6.283 * 0.35 + seedA * 2.0) * 0.7,
        it.home[2] + Math.cos(t * 0.08 * 6.283 * 0.42 + seedA * 3.0) * 0.35,
      );
      if (it.tank) {
        const b = it.tank.base;
        // selected hero jelly approaches the glass facing the visitor
        if (st.sel > 0.001) {
          tmp.v.set(tmp.cam.x - b[0], 0, tmp.cam.z - b[2]).normalize();
          const r = Math.max(0, it.tank.radius - it.scale * 0.42 - 0.1);
          tmp.target.x = THREE.MathUtils.lerp(tmp.target.x, b[0] + tmp.v.x * Math.min(0.9, r), st.sel);
          tmp.target.z = THREE.MathUtils.lerp(tmp.target.z, b[2] + tmp.v.z * Math.min(0.9, r), st.sel);
          tmp.target.y = THREE.MathUtils.lerp(tmp.target.y, b[1] + it.tank.height * 0.55, st.sel);
        }
        // making room: neighbours keep 2.5 m (or the tank wall) from the selected one
        if (selected >= 0 && !isSel && items[selected].tank === it.tank) {
          const sp2 = sim.state[selected].pos;
          tmp.v.copy(tmp.target).sub(sp2);
          const d = tmp.v.length();
          if (d < 2.5) tmp.target.addScaledVector(tmp.v.normalize(), (2.5 - d) * 0.8);
        }
      }
      // pulse thrust: jets upward during contraction
      const thrust = p < 0.35 ? Math.sin((p / 0.35) * Math.PI) : 0;
      st.vel.multiplyScalar(Math.exp(-dt * 1.2));
      st.vel.addScaledVector(tmp.v.copy(tmp.target).sub(st.pos), dt * 0.2 * 0.8 * (1 + st.sel * 4));
      st.vel.y += thrust * 0.12 * dt * sp;
      st.vel.y -= 0.018 * dt * sp;
      // visitor's pointer adds a gentle local current
      if (runtime.pointerActive) {
        tmp.ray.closestPointToPoint(st.pos, tmp.cp);
        const d = tmp.cp.distanceTo(st.pos);
        if (d < 2) {
          tmp.v.copy(st.pos).sub(tmp.cp).normalize();
          st.vel.addScaledVector(tmp.v, (1 - d / 2) * 0.3 * dt * 2);
        }
      }
      const vmax = 0.18 * (1 + st.sel * 3);
      if (st.vel.length() > vmax) st.vel.setLength(vmax);
      st.pos.addScaledVector(st.vel, dt * sp);
      if (it.tank) {
        const b = it.tank.base;
        const rr = Math.max(0.05, it.tank.radius - it.scale * 0.42);
        tmp.v.set(st.pos.x - b[0], 0, st.pos.z - b[2]);
        if (tmp.v.length() > rr) {
          tmp.v.setLength(rr);
          st.pos.x = b[0] + tmp.v.x;
          st.pos.z = b[2] + tmp.v.z;
        }
        st.pos.y = THREE.MathUtils.clamp(st.pos.y, b[1] + 1.2 + it.scale * 1.1, b[1] + it.tank.height - 0.4 - it.scale * 0.3);
      }
      // lean into the drift, slow yaw spin
      st.yaw += dt * sp * 0.05;
      tmp.e.set(THREE.MathUtils.clamp(st.vel.z * 2.5, -0.35, 0.35), st.yaw, THREE.MathUtils.clamp(-st.vel.x * 2.5, -0.35, 0.35));
      tmp.q.setFromEuler(tmp.e);
      const hide = abyss && i % 4 !== 0 ? 0 : 1;
      const sc = it.scale * 0.4 * (1 + st.sel * 0.12) * hide;
      tmp.s.setScalar(sc);
      tmp.m.compose(st.pos, tmp.q, tmp.s);
      sim.bells.setMatrixAt(i, tmp.m);
      // velocity in instance space (unscaled) for tentacle drag
      tmp.inv.copy(tmp.q).invert();
      tmp.v.copy(st.vel).applyQuaternion(tmp.inv).multiplyScalar(1 / Math.max(0.05, it.scale * 0.4));
      sim.vel[i * 3] = tmp.v.x;
      sim.vel[i * 3 + 1] = tmp.v.y;
      sim.vel[i * 3 + 2] = tmp.v.z;
    });
    sim.bells.instanceMatrix.needsUpdate = true;
    sim.aPulse.needsUpdate = true;
    sim.aGlow.needsUpdate = true;
    sim.aVel.needsUpdate = true;
  });

  return (
    <group>
      <primitive object={sim.tents} />
      <primitive object={sim.bells} />
    </group>
  );
}
