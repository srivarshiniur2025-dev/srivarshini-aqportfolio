"use client";

import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type ReactNode } from "react";
import * as THREE from "three";
import type { TankDef } from "@/spec";
import { U } from "@/lib/atmosphere";
import { audio } from "@/lib/audio";
import { exhibitFocus, fx } from "@/lib/fx";
import { CAUSTICS, NOISE } from "@/lib/glsl";
import { FOG_FRAG, FOG_FRAG_HEAD, FOG_VERT, FOG_VERT_HEAD, foggedShader } from "@/lib/materials";
import { runtime, useApp, type SelectionKind } from "@/state/store";
import { darkMetalMaterial, glassMaterial, ledMaterial, metalMaterial } from "../arch/glass";
import { useRoom } from "../Room";

export const PLINTH_H = 0.9;
export const CAP_H = 0.3;

/** Render order inside tanks: back glass < water < contents < front glass. */
export const RO_TANK = { back: 1, water: 2, inside: 3, front: 5 };

const WATER_VERT = /* glsl */ `
  varying vec3 vLocal; varying vec3 vWorld; varying vec3 vN;
  ${FOG_VERT_HEAD}
  void main() {
    vLocal = position;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorld = wp.xyz; vN = normalize(mat3(modelMatrix) * normal);
    vec4 mvPosition = viewMatrix * wp;
    gl_Position = projectionMatrix * mvPosition;
    ${FOG_VERT}
  }
`;

const WATER_FRAG = /* glsl */ `
  uniform vec3 uAccent; uniform float uHeight; uniform float uTime; uniform float uLight; uniform float uRed;
  uniform float uEmissive; uniform float uBio; uniform float uHorror; uniform float uHover;
  varying vec3 vLocal; varying vec3 vWorld; varying vec3 vN;
  ${NOISE}
  ${CAUSTICS}
  ${FOG_FRAG_HEAD}
  void main() {
    float h = clamp(vLocal.y / uHeight, 0.0, 1.0);
    float ang = atan(vLocal.z, vLocal.x);
    // shafts of light falling from the lit cap
    float rays = pow(snoise(vec3(ang * 3.0, h * 1.2 - uTime * 0.05, uTime * 0.08)) * 0.5 + 0.5, 3.0);
    float cs = causticNet(vec2(ang * 2.0, h * 4.0), uTime * 0.6);
    vec3 deep = mix(vec3(0.01, 0.05, 0.09), uAccent * 0.35, 0.35 + 0.65 * h);
    vec3 col = deep + uAccent * (rays * 0.55 * h + cs * 0.18) + uAccent * smoothstep(0.85, 1.0, h) * 0.6;
    col = mix(col, vec3(0.996, 0.294, 0.329) * (0.4 + rays), uRed * 0.65);
    col *= uLight * (0.75 + 0.25 * uEmissive) * (1.0 + uBio * 0.5) * (1.0 - uHorror * 0.5) * (1.0 + uHover * 0.35);
    gl_FragColor = vec4(col, 0.16 + 0.08 * h);
    ${FOG_FRAG}
  }
`;

function waterMaterial(accent: string, height: number) {
  return foggedShader({
    uniforms: {
      uAccent: { value: new THREE.Color(accent) },
      uHeight: { value: height },
      uLight: { value: 1 },
      uRed: { value: 0 },
      uHover: { value: 0 },
      uTime: U.uTime,
      uEmissive: U.uEmissive,
      uBio: U.uBio,
      uHorror: U.uHorror,
    },
    vertexShader: WATER_VERT,
    fragmentShader: WATER_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
  });
}

const SPILL_FRAG = /* glsl */ `
  uniform vec3 uAccent; uniform float uLight; uniform float uEmissive; uniform float uRed;
  varying vec2 vUv;
  ${FOG_FRAG_HEAD}
  void main() {
    float d = length(vUv - 0.5) * 2.0;
    float a = smoothstep(1.0, 0.25, d) * 0.45 + smoothstep(0.32, 0.29, abs(d - 0.62)) * 0.0;
    vec3 c = mix(uAccent, vec3(0.996, 0.294, 0.329), uRed);
    gl_FragColor = vec4(c * a * uLight * uEmissive, 1.0);
    ${FOG_FRAG}
  }
`;

export interface TankProps {
  def: TankDef;
  kind: SelectionKind;
  selectId: string;
  children?: ReactNode;
  /** exhibits slide out of their plinth toward the visitor */
  popout?: boolean;
}

const noRaycast = () => {};
const easeInOut3 = (u: number) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);

/** Cylinder tank (design cylinder_tank): lit cap, glass with specular streaks, glowing subject, accent light ring. */
export default function Tank({ def, kind, selectId, children, popout = false }: TankProps) {
  const room = useRoom();
  const R = def.innerRadiusM + 0.08;
  const H = def.heightM;
  const glassH = H - PLINTH_H;
  const water = useMemo(() => waterMaterial(def.accent, glassH), [def.accent, glassH]);
  const spill = useMemo(
    () =>
      foggedShader({
        uniforms: { uAccent: { value: new THREE.Color(def.accent) }, uLight: water.uniforms.uLight, uEmissive: U.uEmissive, uRed: water.uniforms.uRed },
        vertexShader: `varying vec2 vUv; ${FOG_VERT_HEAD} void main(){ vUv = uv; vec4 mvPosition = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mvPosition; ${FOG_VERT} }`,
        fragmentShader: SPILL_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [def.accent, water],
  );
  const glassFront = useMemo(() => glassMaterial({ tint: "#BFE9FF", opacity: 0.03, rim: def.accent, rimStrength: 0.55, side: THREE.FrontSide }), [def.accent]);
  const glassBack = useMemo(() => glassMaterial({ tint: "#BFE9FF", opacity: 0.02, rim: def.accent, rimStrength: 0.25, side: THREE.BackSide, streaks: 0.5 }), [def.accent]);
  const ledAccent = useMemo(() => ledMaterial(def.accent, 2.4), [def.accent]);
  const ledWarm = useMemo(() => ledMaterial("#FFD9A0", 2.2), []);
  const root = useRef<THREE.Group>(null);
  const mover = useRef<THREE.Group>(null);
  const hit = useRef<THREE.Mesh>(null);
  const st = useRef({ pop: 0, from: 0, to: 0, start: 0, dur: 1.2, dir: new THREE.Vector3(0, 0, 1), hover: 0, red: 0, redStart: -1, dim: 0 });

  const isP02 = def.id === "tank.p02";

  useEffect(
    () =>
      useApp.subscribe((s, prev) => {
        const was = prev.selection?.id === selectId;
        const now = s.selection?.id === selectId;
        if (was === now) return;
        const t = st.current;
        t.from = t.pop;
        t.to = now ? 1 : 0;
        t.start = performance.now() / 1000;
        t.dur = now ? 1.2 : 0.9;
        if (now) {
          const cam = runtime.cameraPos.clone().sub(room.origin);
          t.dir.set(cam.x - def.basePosition[0], 0, cam.z - def.basePosition[2]).normalize();
          if (isP02) {
            t.redStart = performance.now() / 1000;
            fx.sharkPass.value++;
            audio.alert();
          }
        } else if (isP02) t.redStart = -1;
      }),
    [selectId, def, room.origin, isP02],
  );

  useFrame((_, dt) => {
    const t = st.current;
    const app = useApp.getState();
    const now = performance.now() / 1000;
    // while open, the glass lets clicks through to whatever lives inside (e.g. the puzzle cube)
    if (hit.current) hit.current.raycast = app.selection?.id === selectId ? noRaycast : THREE.Mesh.prototype.raycast;
    if (popout) {
      const u = Math.min(1, (now - t.start) / t.dur);
      t.pop = app.reducedMotion ? t.to : t.from + (t.to - t.from) * easeInOut3(u);
      fx.popout.set(def.id, t.pop);
      const sel = app.selection;
      const othersSelected = sel && sel.kind === "exhibit" && sel.id !== selectId ? 1 : 0;
      t.dim += (othersSelected - t.dim) * Math.min(1, dt * 3);
      if (root.current) {
        const x = THREE.MathUtils.lerp(def.basePosition[0], exhibitFocus.x, t.pop);
        const z = THREE.MathUtils.lerp(def.basePosition[2], exhibitFocus.z, t.pop);
        root.current.position.set(x, 0, z);
      }
      if (mover.current) mover.current.scale.setScalar(1 + 0.12 * t.pop);
    }
    (water.uniforms.uLight as THREE.IUniform<number>).value = 1 - 0.65 * t.dim;
    const hov = app.hovered === selectId || app.focusKey === selectId ? 1 : 0;
    t.hover += (hov - t.hover) * Math.min(1, dt * 6);
    (water.uniforms.uHover as THREE.IUniform<number>).value = t.hover;
    if (isP02) {
      // anim.fraud.pulse: 0 → 6 → 1.5 (normalised), expo.out over 1.4 s, holds until close
      let target = 0;
      if (t.redStart > 0) {
        const e = now - t.redStart;
        target = app.reducedMotion ? 0.25 : e < 0.2 ? e / 0.2 : 0.25 + 0.75 * Math.pow(2, -10 * Math.min(1, (e - 0.2) / 1.2));
        t.red = target;
      } else t.red += (0 - t.red) * Math.min(1, dt * 4);
      fx.fraudRed.value = t.red;
      (water.uniforms.uRed as THREE.IUniform<number>).value = t.red;
    }
  });

  const onOver = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    if (useApp.getState().hovered !== selectId) audio.tick();
    useApp.getState().set({ hovered: selectId });
  };
  const onOut = () => {
    if (useApp.getState().hovered === selectId) useApp.getState().set({ hovered: null });
  };
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    useApp.getState().select({ kind, id: selectId });
  };

  return (
    <group ref={root} position={def.basePosition}>
      {/* plinth */}
      <mesh material={darkMetalMaterial()} position={[0, PLINTH_H / 2, 0]}>
        <cylinderGeometry args={[R + 0.26, R + 0.34, PLINTH_H, 48]} />
      </mesh>
      <mesh material={metalMaterial()} position={[0, PLINTH_H - 0.03, 0]}>
        <cylinderGeometry args={[R + 0.3, R + 0.3, 0.06, 48]} />
      </mesh>
      <mesh material={ledWarm} position={[0, 0.18, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[R + 0.33, 0.018, 6, 64]} />
      </mesh>
      <mesh material={ledAccent} position={[0, PLINTH_H + 0.01, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[R + 0.02, 0.022, 6, 64]} />
      </mesh>
      <mesh material={spill} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]} renderOrder={RO_TANK.back}>
        <planeGeometry args={[(R + 1.6) * 2, (R + 1.6) * 2]} />
      </mesh>

      <group ref={mover}>
        {/* glass column */}
        <mesh material={glassBack} position={[0, PLINTH_H + glassH / 2, 0]} renderOrder={RO_TANK.back}>
          <cylinderGeometry args={[R, R, glassH, 64, 1, true]} />
        </mesh>
        <mesh material={water} position={[0, PLINTH_H + glassH / 2, 0]} renderOrder={RO_TANK.water}>
          <cylinderGeometry args={[R - 0.03, R - 0.03, glassH, 48, 1, true]} />
        </mesh>
        <mesh material={glassFront} position={[0, PLINTH_H + glassH / 2, 0]} renderOrder={RO_TANK.front}>
          <cylinderGeometry args={[R, R, glassH, 64, 1, true]} />
        </mesh>
        {/* lit cap */}
        <mesh material={darkMetalMaterial()} position={[0, H + CAP_H / 2, 0]}>
          <cylinderGeometry args={[R + 0.14, R + 0.1, CAP_H, 48]} />
        </mesh>
        <mesh material={metalMaterial()} position={[0, H + CAP_H + 0.02, 0]}>
          <cylinderGeometry args={[R + 0.02, R + 0.14, 0.05, 48]} />
        </mesh>
        <mesh material={ledAccent} position={[0, H + 0.02, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[R + 0.03, 0.026, 6, 64]} />
        </mesh>
        {children}
        {/* hit volume */}
        <mesh ref={hit} position={[0, PLINTH_H + glassH / 2, 0]} onPointerOver={onOver} onPointerOut={onOut} onClick={onClick}>
          <cylinderGeometry args={[R + 0.1, R + 0.1, glassH + CAP_H, 16]} />
          <meshBasicMaterial visible={false} />
        </mesh>
      </group>
    </group>
  );
}
