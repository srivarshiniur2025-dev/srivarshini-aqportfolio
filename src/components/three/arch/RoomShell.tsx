"use client";

import { MeshReflectorMaterial } from "@react-three/drei";
import { useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { U } from "@/lib/atmosphere";
import { CAUSTICS } from "@/lib/glsl";
import { exitDoorOpen, entryDoorOpen, tunnels } from "@/lib/rail";
import { runtime, useApp } from "@/state/store";
import { useRoom, useRoomFrame } from "../Room";
import { RO_GLASS } from "../env/Ocean";
import { darkMetalMaterial, glassMaterial, ledMaterial, metalMaterial, goldMaterial } from "./glass";
import { ROOM, WINDOW_CENTER_Z, roomFrameGeometry, roomLedGeometry, roomShape } from "./geometry";

function Floor() {
  const room = useRoom();
  const quality = useApp((s) => s.quality);
  const [reflect, setReflect] = useState(false);
  const geo = useMemo(() => new THREE.ShapeGeometry(roomShape(0), 48), []);
  const skirt = useMemo(() => {
    const g = new THREE.ExtrudeGeometry(roomShape(0), { depth: 2.4, bevelEnabled: false, curveSegments: 48 });
    return g;
  }, []);
  const overlay = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uTime: U.uTime, uCaustic: U.uCaustic, uShadow: U.uWhaleShadow, uEmissive: U.uEmissive, uBio: U.uBio, uFogColor: U.uFogColor },
        vertexShader: /* glsl */ `
          varying vec3 vWorld; varying vec2 vLocal;
          void main(){ vLocal = position.xy; vec4 wp = modelMatrix * vec4(position, 1.0); vWorld = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime; uniform float uCaustic; uniform float uShadow; uniform float uEmissive; uniform float uBio;
          varying vec3 vWorld; varying vec2 vLocal;
          ${CAUSTICS}
          void main(){
            // local: x, y = -z (room)
            float zl = -vLocal.y;
            float c = caustics(vWorld, uTime) * uCaustic * (1.0 - 0.65 * uShadow);
            // brighter where light falls through the dome and window
            float dome = smoothstep(12.0, 3.0, length(vec2(vLocal.x, zl - 2.0)));
            float win = smoothstep(0.0, -10.0, zl) * 0.6;
            vec3 col = vec3(0.28, 0.62, 0.82) * c * (0.08 + dome * 0.22 + win * 0.12);
            gl_FragColor = vec4(col, 1.0);
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      }),
    [],
  );
  const std = useMemo(
    () => new THREE.MeshStandardMaterial({ color: "#06202F", roughness: 0.2, metalness: 0.6, envMapIntensity: 1.2 }),
    [],
  );

  useRoomFrame(() => {
    const want = room.active.current && quality === "high" && runtime.tunnelFactor < 0.2;
    if (want !== reflect) setReflect(want);
  });

  return (
    <group>
      <mesh geometry={geo} rotation={[-Math.PI / 2, 0, 0]} receiveShadow material={reflect ? undefined : std}>
        {reflect ? (
          <MeshReflectorMaterial
            resolution={512}
            blur={[320, 90]}
            mixBlur={1}
            mixStrength={1.8}
            mixContrast={1.05}
            mirror={0.55}
            depthScale={0.8}
            minDepthThreshold={0.3}
            maxDepthThreshold={1.3}
            color="#06202F"
            roughness={0.35}
            metalness={0.6}
            envMapIntensity={1}
          />
        ) : null}
      </mesh>
      <mesh geometry={geo} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.006, 0]} material={overlay} renderOrder={1} />
      <mesh geometry={skirt} rotation={[-Math.PI / 2, 0, 0]} position={[0, -2.402, 0]} material={darkMetalMaterial()} />
    </group>
  );
}

/** Iris door set into the curved window; blades swing and retract into the ring as the visitor approaches. */
function IrisDoor({ center, radius, roomIndex }: { center: THREE.Vector3; radius: number; roomIndex: number }) {
  const blades = useRef<THREE.Group[]>([]);
  const glow = useRef<THREE.Mesh>(null);
  const N = 9;
  const { bladeGeo, bladeMat, edgeMat } = useMemo(() => {
    const R = radius * 1.04;
    const a0 = 0;
    const a1 = ((Math.PI * 2) / N) * 1.35;
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(-R * Math.cos(a0) + R * Math.cos(a1), -R * Math.sin(a0) + R * Math.sin(a1));
    shape.quadraticCurveTo(-R * 0.55, R * 0.25, -R, 0);
    shape.lineTo(0, 0);
    const bladeGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 1 });
    const bladeMat = new THREE.MeshStandardMaterial({ color: "#2a3743", roughness: 0.3, metalness: 0.95, envMapIntensity: 1.3 });
    const edgeMat = ledMaterial("#7FE6FF", 2.4);
    return { bladeGeo, bladeMat, edgeMat };
  }, [radius]);
  const glowMat = useMemo(() => ledMaterial("#7FE6FF", 1.6, true), []);

  useRoomFrame(() => {
    const open = exitDoorOpen(roomIndex, runtime.progress);
    const e = open < 0.5 ? 4 * open * open * open : 1 - Math.pow(-2 * open + 2, 3) / 2;
    blades.current.forEach((g, i) => {
      if (!g) return;
      const base = (i / N) * Math.PI * 2;
      g.rotation.z = base + e * 1.05;
      const s = 1 - e * 0.82;
      g.scale.set(s, s, 1);
      g.visible = e < 0.995;
    });
    if (glow.current) (glow.current.material as THREE.ShaderMaterial).uniforms.uIntensity.value = 1.6 + e * 2.2;
  });

  return (
    <group position={center}>
      {Array.from({ length: N }).map((_, i) => {
        const a = (i / N) * Math.PI * 2;
        return (
          <group key={i} position={[Math.cos(a) * radius * 1.04, Math.sin(a) * radius * 1.04, 0.02 + i * 0.004]}>
            <group ref={(el) => void (blades.current[i] = el!)}>
              <mesh geometry={bladeGeo} material={bladeMat} />
            </group>
          </group>
        );
      })}
      <mesh material={metalMaterial()}>
        <torusGeometry args={[radius + 0.22, 0.26, 16, 96]} />
      </mesh>
      <mesh ref={glow} position={[0, 0, 0.18]} material={glowMat}>
        <torusGeometry args={[radius + 0.02, 0.035, 8, 128]} />
      </mesh>
      <mesh position={[0, 0, 0.2]} material={goldMaterial()}>
        <torusGeometry args={[radius + 0.48, 0.05, 8, 128]} />
      </mesh>
      <mesh position={[0, -radius - 0.55, 0.25]} material={edgeMat}>
        <boxGeometry args={[1.2, 0.04, 0.04]} />
      </mesh>
    </group>
  );
}

/** Two arched panels that part sideways while the visitor travels the tunnel, then seal behind them. */
function SlidingDoor({ center, radius, roomIndex }: { center: THREE.Vector3; radius: number; roomIndex: number }) {
  const left = useRef<THREE.Mesh>(null);
  const right = useRef<THREE.Mesh>(null);
  const geo = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(0, -radius);
    s.absarc(0, 0, radius, -Math.PI / 2, Math.PI / 2, false);
    s.lineTo(0, -radius);
    return new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: false, curveSegments: 32 });
  }, [radius]);
  const mat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: "#1d2a35", roughness: 0.25, metalness: 0.9, envMapIntensity: 1.2, transparent: true, opacity: 0.94 }),
    [],
  );
  useRoomFrame(() => {
    const o = entryDoorOpen(roomIndex, runtime.progress);
    const e = o * o * (3 - 2 * o);
    if (left.current) left.current.position.x = -e * (radius + 0.4);
    if (right.current) right.current.position.x = e * (radius + 0.4);
  });
  return (
    <group position={center}>
      <mesh ref={left} geometry={geo} material={mat} rotation={[0, Math.PI, 0]} position={[0, 0, 0.05]} />
      <mesh ref={right} geometry={geo} material={mat} position={[0, 0, -0.05]} />
      <mesh material={metalMaterial()}>
        <torusGeometry args={[radius + 0.18, 0.22, 16, 96]} />
      </mesh>
      <mesh position={[0, 0, -0.2]} material={ledMaterial("#FFD9A0", 2.2)}>
        <torusGeometry args={[radius + 0.42, 0.035, 8, 128]} />
      </mesh>
    </group>
  );
}

export default function RoomShell({ index }: { index: number }) {
  const exit = tunnels.find((t) => t.from === index);
  const entry = tunnels.find((t) => t.to === index);
  const exitDoor = exit ? exit.exitDoorLocal.clone() : null;
  const entryDoor = entry ? entry.entryDoorLocal.clone() : null;
  const doorR = exit?.radius ?? entry?.radius ?? 3.2;

  const parts = useMemo(() => {
    const arc = THREE.MathUtils.degToRad(ROOM.windowArcDeg);
    const windowGeo = new THREE.CylinderGeometry(ROOM.windowR, ROOM.windowR, ROOM.height, 96, 6, true, Math.PI - arc / 2, arc);
    const windowMat = glassMaterial({
      opacity: 0.03,
      streaks: 1,
      door: exitDoor ? new THREE.Vector3(exitDoor.x, exitDoor.y - 4.5, doorR + 0.05) : null,
    });
    const sideGeo = new THREE.PlaneGeometry(20.8, ROOM.height);
    const sideMat = glassMaterial({ opacity: 0.05, streaks: 0.7 });
    const backGeo = new THREE.PlaneGeometry(28, ROOM.height);
    const backMat = glassMaterial({
      opacity: 0.06,
      streaks: 0.6,
      door: entryDoor ? new THREE.Vector3(-entryDoor.x, entryDoor.y - 4.5, doorR + 0.05) : null,
    });
    const domeGeo = new THREE.SphereGeometry(ROOM.domeR, 64, 18, 0, Math.PI * 2, 0, Math.PI / 2);
    domeGeo.scale(1, ROOM.domeH / ROOM.domeR, 1);
    const domeMat = glassMaterial({ opacity: 0.04, streaks: 0.5, tint: "#9fe0ff" });
    const ceilShape = roomShape(0);
    const hole = new THREE.Path();
    hole.absarc(0, -ROOM.domeZ, ROOM.domeR, 0, Math.PI * 2, true);
    ceilShape.holes.push(hole);
    const ceilGeo = new THREE.ShapeGeometry(ceilShape, 48);
    const frame = roomFrameGeometry();
    const leds = roomLedGeometry();
    return { windowGeo, windowMat, sideGeo, sideMat, backGeo, backMat, domeGeo, domeMat, ceilGeo, frame, leds };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  return (
    <group>
      <Floor />
      <mesh geometry={parts.windowGeo} material={parts.windowMat} position={[0, 4.5, WINDOW_CENTER_Z]} renderOrder={RO_GLASS} />
      <mesh geometry={parts.sideGeo} material={parts.sideMat} position={[-ROOM.halfW, 4.5, 3.6]} rotation={[0, Math.PI / 2, 0]} renderOrder={RO_GLASS} />
      <mesh geometry={parts.sideGeo} material={parts.sideMat} position={[ROOM.halfW, 4.5, 3.6]} rotation={[0, -Math.PI / 2, 0]} renderOrder={RO_GLASS} />
      <mesh geometry={parts.backGeo} material={parts.backMat} position={[0, 4.5, ROOM.backZ]} rotation={[0, Math.PI, 0]} renderOrder={RO_GLASS} />
      <mesh geometry={parts.domeGeo} material={parts.domeMat} position={[0, ROOM.ceilY, ROOM.domeZ]} renderOrder={RO_GLASS} />
      <mesh geometry={parts.ceilGeo} position={[0, ROOM.ceilY, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <meshStandardMaterial attach="material" color="#0e1820" roughness={0.4} metalness={0.85} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={parts.frame} material={metalMaterial()} castShadow />
      <mesh geometry={parts.leds} material={ledMaterial("#FFD9A0", 2.2)} />
      {exitDoor ? <IrisDoor center={new THREE.Vector3(0, exitDoor.y, ROOM.windowZ + 0.05)} radius={doorR + 0.05} roomIndex={index} /> : null}
      {entryDoor ? <SlidingDoor center={new THREE.Vector3(0, entryDoor.y, ROOM.backZ)} radius={doorR + 0.05} roomIndex={index} /> : null}
    </group>
  );
}
