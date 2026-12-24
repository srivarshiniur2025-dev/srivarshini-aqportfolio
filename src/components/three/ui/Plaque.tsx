"use client";

import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { Text } from "@react-three/drei";
import { useMemo, useRef, type ReactNode } from "react";
import * as THREE from "three";
import { U } from "@/lib/atmosphere";
import { iconTexture } from "@/lib/icons";
import { FOG_FRAG, FOG_FRAG_HEAD, FOG_VERT, FOG_VERT_HEAD, foggedShader } from "@/lib/materials";
import { audio } from "@/lib/audio";
import { useApp } from "@/state/store";
import { useRoom, useRoomFrame } from "../Room";

export const FONTS = {
  display: "/fonts/cormorant-garamond-latin-600-normal.woff",
  displayMedium: "/fonts/cormorant-garamond-latin-500-normal.woff",
  displayItalic: "/fonts/cormorant-garamond-latin-500-italic.woff",
  body: "/fonts/eb-garamond-latin-400-normal.woff",
  bodyBold: "/fonts/eb-garamond-latin-600-normal.woff",
  ui: "/fonts/montserrat-latin-500-normal.woff",
  uiBold: "/fonts/montserrat-latin-600-normal.woff",
};

export const TEXT = {
  primary: "#F4F1EA",
  cool: "#EAF7FF",
  secondary: "#C4DCE8",
  gold: "#E8B978",
  cyan: "#7FE6FF",
};

const VERT = /* glsl */ `
  varying vec2 vUv; varying vec3 vWorld; varying vec3 vN;
  ${FOG_VERT_HEAD}
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorld = wp.xyz; vN = normalize(mat3(modelMatrix) * normal);
    vec4 mvPosition = viewMatrix * wp;
    gl_Position = projectionMatrix * mvPosition;
    ${FOG_VERT}
  }
`;

const FRAG = /* glsl */ `
  uniform vec2 uSize; uniform float uRadius; uniform vec3 uFill; uniform float uFillAlpha; uniform vec3 uBorder;
  uniform vec3 uAccent; uniform float uHover; uniform float uFrost; uniform float uTime; uniform float uEmissive;
  uniform float uBio; uniform float uHorror; uniform float uTab;
  varying vec2 vUv; varying vec3 vWorld; varying vec3 vN;
  ${FOG_FRAG_HEAD}
  float sdRound(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
  void main() {
    vec2 p = (vUv - 0.5) * uSize;
    float d = sdRound(p, uSize * 0.5 - 0.01, uRadius);
    // optional raised centre tab on the top edge (title plaques)
    float tab = sdRound(p - vec2(0.0, uSize.y * 0.5 - 0.02), vec2(uSize.x * 0.12, 0.16), 0.1);
    d = mix(d, min(d, tab), uTab);
    float aa = fwidth(d) * 1.2;
    float inside = 1.0 - smoothstep(-aa, aa, d);
    if (inside < 0.01) discard;
    vec3 V = normalize(cameraPosition - vWorld);
    float fres = pow(1.0 - abs(dot(normalize(vN), V)), 2.0);
    // frosted gradient (glass_panel) or deep navy (exhibit_plaque)
    vec3 frost = mix(vec3(0.59, 0.86, 1.0) * 0.16, vec3(0.08, 0.27, 0.43) * 0.1, vUv.y * -1.0 + 1.0);
    vec3 col = mix(uFill, frost + vec3(0.03, 0.08, 0.12), uFrost);
    float a = mix(uFillAlpha, 0.5, uFrost);
    // hairline border + inner glow
    float border = 1.0 - smoothstep(0.0, aa * 1.5, abs(d + 0.035) - 0.008);
    float inner = exp(-max(0.0, -d) * 9.0) * 0.35;
    vec3 bc = mix(uBorder, vec3(0.67, 0.9, 1.0), uFrost);
    float glowK = (1.0 + uHover * 0.6) * (0.8 + 0.2 * uEmissive) * (1.0 + uBio * 0.4) * (1.0 - uHorror * 0.35);
    col += bc * border * 1.6 * glowK + uAccent * inner * glowK * 0.7;
    // sheen sweep on hover
    float sweep = smoothstep(0.08, 0.0, abs(vUv.x + vUv.y * 0.4 - fract(uTime * 0.25) * 1.8 + 0.2));
    col += vec3(0.8, 0.95, 1.0) * sweep * (0.05 + uHover * 0.12);
    col += vec3(0.6, 0.85, 1.0) * fres * 0.15;
    a = max(a, border * 0.95);
    gl_FragColor = vec4(col, a * inside);
    ${FOG_FRAG}
  }
`;

export function plaqueMaterial(o: { size: [number, number]; variant: "plaque" | "frost"; accent?: string; border?: string; tab?: boolean; radius?: number }) {
  return foggedShader({
    uniforms: {
      uSize: { value: new THREE.Vector2(...o.size) },
      uRadius: { value: o.radius ?? 0.16 },
      uFill: { value: new THREE.Color("#041424") },
      uFillAlpha: { value: 0.85 },
      uBorder: { value: new THREE.Color(o.border ?? "#E8B978") },
      uAccent: { value: new THREE.Color(o.accent ?? "#5DC9EA") },
      uHover: { value: 0 },
      uFrost: { value: o.variant === "frost" ? 1 : 0 },
      uTab: { value: o.tab ? 1 : 0 },
      uTime: U.uClock,
      uEmissive: U.uEmissive,
      uBio: U.uBio,
      uHorror: U.uHorror,
    },
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

export interface PlaqueProps {
  id: string;
  position: [number, number, number];
  rotation?: [number, number, number];
  size: [number, number];
  variant?: "plaque" | "frost";
  accent?: string;
  border?: string;
  tab?: boolean;
  radius?: number;
  interactive?: boolean;
  onActivate?: () => void;
  children?: ReactNode;
  renderOrder?: number;
}

/** 3D plaque (spec group.plaques): SDF rounded glass, gold hairline, lift + emissive on hover, magnetic tilt. */
export function Plaque({
  id,
  position,
  rotation = [0, 0, 0],
  size,
  variant = "plaque",
  accent,
  border,
  tab,
  radius,
  interactive = true,
  onActivate,
  children,
  renderOrder = 6,
}: PlaqueProps) {
  const [w, h] = size;
  const mat = useMemo(() => plaqueMaterial({ size: [w, h], variant, accent, border, tab, radius }), [w, h, variant, accent, border, tab, radius]);
  const lift = useRef<THREE.Group>(null);
  const st = useRef({ hover: 0, tiltX: 0, tiltY: 0, tx: 0, ty: 0 });

  useFrame((_, dt) => {
    const app = useApp.getState();
    const on = app.hovered === id || app.focusKey === id ? 1 : 0;
    const s = st.current;
    s.hover += (on - s.hover) * Math.min(1, dt / 0.12);
    if (!on) {
      s.tx = 0;
      s.ty = 0;
    }
    s.tiltX += (s.tx - s.tiltX) * Math.min(1, dt * 6);
    s.tiltY += (s.ty - s.tiltY) * Math.min(1, dt * 6);
    (mat.uniforms.uHover as THREE.IUniform<number>).value = s.hover;
    if (lift.current) {
      lift.current.position.set(0, 0.12 * s.hover, 0.08 * s.hover);
      lift.current.rotation.set(s.tiltX, s.tiltY, 0);
    }
  });

  const handlers = interactive
    ? {
        onPointerOver: (e: ThreeEvent<PointerEvent>) => {
          e.stopPropagation();
          if (useApp.getState().hovered !== id) audio.tick();
          useApp.getState().set({ hovered: id });
        },
        onPointerOut: () => {
          if (useApp.getState().hovered === id) useApp.getState().set({ hovered: null });
        },
        onPointerMove: (e: ThreeEvent<PointerEvent>) => {
          if (!e.uv) return;
          // magnetic tilt toward the cursor
          st.current.ty = (e.uv.x - 0.5) * 0.16;
          st.current.tx = -(e.uv.y - 0.5) * 0.12;
        },
        onClick: (e: ThreeEvent<MouseEvent>) => {
          e.stopPropagation();
          onActivate?.();
        },
      }
    : {};

  return (
    <group position={position} rotation={rotation}>
      <group ref={lift}>
        <mesh material={mat} renderOrder={renderOrder} {...handlers}>
          <planeGeometry args={[w, h]} />
        </mesh>
        <group position={[0, 0, 0.012]}>{children}</group>
      </group>
    </group>
  );
}

/** Keeps a room title facing the visitor while the camera orbits the chamber. */
export function FaceCamera({ position, children }: { position: [number, number, number]; children: ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  const room = useRoom();
  useRoomFrame(({ camera }) => {
    if (!ref.current) return;
    const lx = camera.position.x - room.origin.x - position[0];
    const lz = camera.position.z - room.origin.z - position[2];
    ref.current.rotation.y = Math.atan2(lx, lz);
  });
  return (
    <group ref={ref} position={position}>
      {children}
    </group>
  );
}

/** Thin-outline Lucide icon as a glowing billboard-free plane. */
export function Icon3D({ name, size = 0.4, color = "#EAF7FF", position = [0, 0, 0] as [number, number, number], renderOrder = 7 }: { name: string; size?: number; color?: string; position?: [number, number, number]; renderOrder?: number }) {
  const tex = useMemo(() => iconTexture(name), [name]);
  return (
    <mesh position={position} renderOrder={renderOrder}>
      <planeGeometry args={[size, size]} />
      <meshBasicMaterial map={tex} color={color} transparent depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

/** Convenience wrapper around troika text with the design-system fonts. */
export function Label({
  children,
  font = "body",
  size = 0.32,
  color = TEXT.primary,
  position = [0, 0, 0] as [number, number, number],
  maxWidth,
  spacing = 0,
  align = "center",
  lineHeight = 1.2,
  anchorY = "middle",
  renderOrder = 7,
  glow = 0,
}: {
  children: string;
  font?: keyof typeof FONTS;
  size?: number;
  color?: string;
  position?: [number, number, number];
  maxWidth?: number;
  spacing?: number;
  align?: "left" | "center" | "right";
  lineHeight?: number;
  anchorY?: "top" | "middle" | "bottom";
  renderOrder?: number;
  glow?: number;
}) {
  return (
    <Text
      font={FONTS[font]}
      fontSize={size}
      color={color}
      position={position}
      maxWidth={maxWidth}
      letterSpacing={spacing}
      textAlign={align}
      anchorX="center"
      anchorY={anchorY}
      lineHeight={lineHeight}
      renderOrder={renderOrder}
      outlineWidth={glow > 0 ? size * 0.035 : 0}
      outlineBlur={glow > 0 ? size * 0.14 : 0}
      outlineColor={TEXT.cyan}
      outlineOpacity={glow}
    >
      {children}
    </Text>
  );
}
