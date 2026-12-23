"use client";

import { useMemo, useRef } from "react";
import * as THREE from "three";
import { paths } from "@/spec";
import { patchMaterial } from "@/lib/materials";
import { runtime, useApp } from "@/state/store";
import { localRay, useRoom, useRoomFrame } from "../Room";
import { PathFollower } from "./path";

let cache: {
  shell: THREE.BufferGeometry;
  plastron: THREE.BufferGeometry;
  head: THREE.BufferGeometry;
  front: THREE.BufferGeometry;
  rear: THREE.BufferGeometry;
  shellMat: THREE.Material;
  skinMat: THREE.Material;
} | null = null;

function flipperGeometry(len: number, width: number) {
  const shape = new THREE.Shape();
  shape.moveTo(0, -width * 0.35);
  shape.bezierCurveTo(len * 0.35, -width * 0.7, len * 0.8, -width * 0.35, len, -width * 0.05);
  shape.bezierCurveTo(len * 0.8, width * 0.25, len * 0.35, width * 0.45, 0, width * 0.35);
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth: 0.025, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 2, curveSegments: 10 });
  g.translate(0, 0, -0.0125);
  g.rotateX(Math.PI / 2);
  return g;
}

function build() {
  if (cache) return cache;
  // carapace: half ellipsoid with a gentle keel
  const shell = new THREE.SphereGeometry(0.5, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2);
  shell.scale(0.82, 0.36, 1.0);
  const sp = shell.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < sp.count; i++) {
    const x = sp.getX(i);
    const z = sp.getZ(i);
    const y = sp.getY(i);
    sp.setY(i, y + Math.max(0, 0.03 - Math.abs(x) * 0.12) + (z > 0.2 ? -0.03 * (z - 0.2) : 0));
    // pointed rear
    if (z > 0) sp.setX(i, x * (1 - 0.35 * Math.pow(z / 0.5, 2)));
  }
  shell.computeVertexNormals();
  const plastron = new THREE.CircleGeometry(0.5, 40);
  plastron.rotateX(Math.PI / 2);
  plastron.scale(0.78, 1, 0.95);
  const head = new THREE.SphereGeometry(0.11, 20, 14);
  head.scale(0.9, 0.8, 1.35);
  const front = flipperGeometry(0.62, 0.2);
  const rear = flipperGeometry(0.2, 0.14);

  const shellMat = patchMaterial(new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.45, metalness: 0.05 }), {
    key: "turtleShell",
    caustics: 1.6,
    noise: true,
    fragmentHead: /* glsl */ `
      vec2 vor(vec2 p) {
        vec2 n = floor(p); vec2 f = fract(p); float d1 = 8.0; float d2 = 8.0;
        for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
          vec2 g = vec2(float(i), float(j));
          vec2 o = vec2(hash12(n + g), hash12(n + g + 17.3)) * 0.7 + 0.15;
          float d = length(g + o - f);
          if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
        }
        return vec2(d1, d2);
      }
    `,
    fragmentColor: /* glsl */ `
      vec2 v = vor(vCLocal.xz * vec2(5.5, 4.5));
      float edge = smoothstep(0.03, 0.12, v.y - v.x);
      float radial = v.x;
      vec3 c = mix(vec3(0.33, 0.2, 0.08), vec3(0.62, 0.46, 0.2), radial * 1.2);
      c = mix(c, vec3(0.86, 0.72, 0.42), smoothstep(0.35, 0.65, snoise(vCLocal * 14.0)) * 0.35);
      c *= mix(0.35, 1.0, edge);
      if (vCLocal.y < 0.005) c = vec3(0.82, 0.72, 0.5);
      diffuseColor.rgb *= c;
    `,
    fragmentEmissive: /* glsl */ `
      vec3 Vv = normalize(cameraPosition - vCWorld);
      totalEmissiveRadiance += vec3(0.36, 0.79, 0.92) * pow(1.0 - abs(dot(normalize(vCNormal), Vv)), 3.0) * (0.15 + uBio * 0.35);
    `,
  });
  const skinMat = patchMaterial(new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.6, metalness: 0.0 }), {
    key: "turtleSkin",
    caustics: 1.2,
    noise: true,
    fragmentColor: /* glsl */ `
      float s = snoise(vCLocal * 38.0);
      vec3 c = mix(vec3(0.24, 0.2, 0.12), vec3(0.72, 0.62, 0.4), smoothstep(-0.2, 0.4, s));
      c = mix(c, vec3(0.9, 0.85, 0.7), smoothstep(-0.04, -0.1, vCNormal.y) * 0.4);
      diffuseColor.rgb *= c;
    `,
    fragmentEmissive: /* glsl */ `
      vec3 Vv = normalize(cameraPosition - vCWorld);
      totalEmissiveRadiance += vec3(0.36, 0.79, 0.92) * pow(1.0 - abs(dot(normalize(vCNormal), Vv)), 3.0) * (0.12 + uBio * 0.3);
    `,
  });
  cache = { shell, plastron, head, front, rear, shellMat, skinMat };
  return cache;
}

/** Rowing stroke: quick power stroke (40 %), slow recovery. Returns -1..1. */
function stroke(p: number) {
  const f = p - Math.floor(p);
  if (f < 0.4) return Math.cos((f / 0.4) * Math.PI);
  return -Math.cos(((f - 0.4) / 0.6) * Math.PI);
}

function OneTurtle({ follower, scale, seed }: { follower: PathFollower; scale: number; seed: number }) {
  const c = useMemo(build, []);
  const room = useRoom();
  const root = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const fl = useRef<THREE.Group>(null);
  const fr = useRef<THREE.Group>(null);
  const rl = useRef<THREE.Group>(null);
  const rr = useRef<THREE.Group>(null);
  const st = useRef({ lt: seed * 40, ph: seed, glide: 0, rest: 0, restUntil: 0, nextRest: 40 + seed * 30, look: new THREE.Vector2() });
  const tmp = useMemo(
    () => ({ p: new THREE.Vector3(), q: new THREE.Quaternion(), ray: new THREE.Ray(), cp: new THREE.Vector3(), inv: new THREE.Matrix4() }),
    [],
  );

  useRoomFrame((_, dt) => {
    const g = root.current;
    if (!g) return;
    const s = st.current;
    const t = runtime.time;
    const mode = useApp.getState().mode;
    g.visible = mode !== "mode.abyss";
    // resting: brief hover with flippers spread (more often in calm mode)
    if (t > s.nextRest && s.restUntil < t) {
      s.restUntil = t + 5 + (seed % 1) * 5;
      s.nextRest = t + (mode === "mode.calm" ? 30 : 60) + ((Math.sin(t * 3.1 + seed) + 1) / 2) * 40;
    }
    s.rest += ((t < s.restUntil ? 1 : 0) - s.rest) * Math.min(1, dt * 0.4);
    s.lt += dt * runtime.speed * (1 - 0.8 * s.rest);
    follower.pose(s.lt, dt, tmp.p, tmp.q);
    g.position.copy(tmp.p);
    g.quaternion.slerp(tmp.q, Math.min(1, dt * 1.5));
    // 3 strokes then a glide of ~1 stroke length
    const cyc = (t / 3.8 + seed) % 4;
    const glideTarget = cyc > 3 ? 1 : 0;
    s.glide += (Math.max(glideTarget, s.rest) - s.glide) * Math.min(1, dt * 1.25);
    s.ph += dt * runtime.speed * (1 / 3.8) * (1 - s.glide * 0.85);
    const k = stroke(s.ph) * (1 - s.glide);
    const sweep = 0.5 + 0.5 * stroke(s.ph + 0.25) * (1 - s.glide);
    const down = THREE.MathUtils.degToRad(35) * k;
    for (const f of [fl.current, fr.current]) f?.rotation.set(0, -(0.35 + sweep * 0.45 + s.glide * 0.5), 0.15 + down);
    const rk = THREE.MathUtils.degToRad(12) * stroke(s.ph + 0.5) * (1 - s.glide);
    for (const f of [rl.current, rr.current]) f?.rotation.set(0, -1.2, rk);
    // head turns toward the pointer within 4 m
    let lx = Math.sin(t * 0.4 + seed) * 0.15;
    let ly = 0;
    if (runtime.pointerActive) {
      localRay(room, tmp.ray);
      tmp.ray.closestPointToPoint(tmp.p, tmp.cp);
      if (tmp.cp.distanceTo(tmp.p) < 4) {
        tmp.inv.copy(g.matrixWorld).invert();
        const l = tmp.cp.clone().add(room.origin).applyMatrix4(tmp.inv);
        lx = THREE.MathUtils.clamp(Math.atan2(-l.x, -l.z), -0.6, 0.6);
        ly = THREE.MathUtils.clamp(Math.atan2(l.y, Math.hypot(l.x, l.z)), -0.3, 0.4);
      }
    }
    s.look.x += (lx - s.look.x) * Math.min(1, dt * 2);
    s.look.y += (ly - s.look.y) * Math.min(1, dt * 2);
    if (headRef.current) headRef.current.rotation.set(s.look.y - 0.1 + Math.sin(s.ph * 6.28) * 0.03, s.look.x, 0);
  });

  return (
    <group ref={root} scale={scale}>
      <mesh geometry={c.shell} material={c.shellMat} />
      <mesh geometry={c.plastron} material={c.skinMat} position={[0, 0.002, 0]} />
      <group ref={headRef} position={[0, 0.06, -0.5]}>
        <mesh geometry={c.head} material={c.skinMat} position={[0, 0.01, -0.1]} />
        <mesh position={[0.07, 0.04, -0.16]}>
          <sphereGeometry args={[0.018, 8, 8]} />
          <meshStandardMaterial color="#050505" roughness={0.2} />
        </mesh>
        <mesh position={[-0.07, 0.04, -0.16]}>
          <sphereGeometry args={[0.018, 8, 8]} />
          <meshStandardMaterial color="#050505" roughness={0.2} />
        </mesh>
      </group>
      <group position={[0.3, 0.01, -0.26]}>
        <group ref={fr}>
          <mesh geometry={c.front} material={c.skinMat} />
        </group>
      </group>
      <group position={[-0.3, 0.01, -0.26]} scale={[-1, 1, 1]}>
        <group ref={fl}>
          <mesh geometry={c.front} material={c.skinMat} />
        </group>
      </group>
      <group position={[0.22, 0.0, 0.36]}>
        <group ref={rr}>
          <mesh geometry={c.rear} material={c.skinMat} />
        </group>
      </group>
      <group position={[-0.22, 0.0, 0.36]} scale={[-1, 1, 1]}>
        <group ref={rl}>
          <mesh geometry={c.rear} material={c.skinMat} />
        </group>
      </group>
    </group>
  );
}

/** Sea turtles on path.turtle.arc (instance phase offset 0.45). */
export default function Turtles({ count = 2 }: { count?: number }) {
  const p = paths["path.turtle.arc"];
  const items = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        f: new PathFollower(p.points, p.cycleSec, i * 0.45, 14),
        scale: 1.25 * (i === 0 ? 1 : 0.85),
        seed: i * 0.53 + 0.2,
      })),
    [count, p],
  );
  return (
    <group>
      {items.map((it, i) => (
        <OneTurtle key={i} follower={it.f} scale={it.scale} seed={it.seed} />
      ))}
    </group>
  );
}
