"use client";

import { useMemo } from "react";
import * as THREE from "three";
import { patchMaterial } from "@/lib/materials";
import { rng } from "@/lib/random";
import { runtime, useApp } from "@/state/store";
import { terrainHeight } from "@/lib/terrain";
import { localRay, useRoom, useRoomFrame } from "../Room";
import { fishGeometry } from "./build";
import { fishMaterial, FISH_VARIANTS } from "./FishSchool";

/** Anemone (instanced swaying tentacles with glowing tips) hosting a family of clownfish. */
export default function Clownfish({ anchor = [-19, 1.2, -14] as [number, number, number], count = 6, radius = 2 }) {
  const room = useRoom();

  const anemone = useMemo(() => {
    const r = rng(77);
    const N = 150;
    const geo = new THREE.CapsuleGeometry(0.035, 0.5, 3, 6);
    geo.translate(0, 0.28, 0);
    const mat = patchMaterial(new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.55 }), {
      key: "anemone",
      caustics: 1.0,
      varyings: "varying float vH; varying float vSeed;",
      vertexBegin: /* glsl */ `
        vH = clamp(position.y / 0.56, 0.0, 1.0);
        #ifdef USE_INSTANCING
          vec3 ip = instanceMatrix[3].xyz;
        #else
          vec3 ip = vec3(0.0);
        #endif
        vSeed = fract(sin(dot(ip.xz, vec2(12.9898, 78.233))) * 43758.5453);
        float w = vH * vH;
        transformed.x += sin(uTime * 1.1 + ip.x * 3.0 + ip.z * 2.0) * 0.09 * w;
        transformed.z += cos(uTime * 0.9 + ip.z * 3.0 + vSeed * 6.0) * 0.07 * w;
      `,
      fragmentColor: /* glsl */ `
        vec3 base = mix(vec3(0.55, 0.22, 0.45), vec3(0.85, 0.45, 0.75), vSeed);
        diffuseColor.rgb *= mix(base * 0.6, base, vH);
      `,
      fragmentEmissive: /* glsl */ `
        float tip = smoothstep(0.82, 1.0, vH);
        totalEmissiveRadiance += vec3(1.0, 0.55, 0.85) * tip * (0.5 + uBio * 1.4) * uEmissive;
      `,
    });
    const mesh = new THREE.InstancedMesh(geo, mat, N);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    for (let i = 0; i < N; i++) {
      const a = r.range(0, Math.PI * 2);
      const d = Math.sqrt(r.next()) * 0.85;
      const x = Math.cos(a) * d;
      const z = Math.sin(a) * d;
      e.set(Math.sin(a) * d * 0.9 + r.range(-0.2, 0.2), 0, -Math.cos(a) * d * 0.9 + r.range(-0.2, 0.2));
      q.setFromEuler(e);
      m.compose(new THREE.Vector3(x, 0.12 - d * 0.1, z), q, new THREE.Vector3(1, r.range(0.7, 1.2), 1));
      mesh.setMatrixAt(i, m);
    }
    return mesh;
  }, []);

  const fish = useMemo(() => {
    const geo = fishGeometry("slim").clone();
    const phase = new Float32Array(count).map((_, i) => (i * 0.618) % 1);
    const speed = new Float32Array(count).fill(1);
    const variant = new Float32Array(count).fill(FISH_VARIANTS.clown);
    geo.setAttribute("aPhase", new THREE.InstancedBufferAttribute(phase, 1));
    const aSpeed = new THREE.InstancedBufferAttribute(speed, 1).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute("aSpeed", aSpeed);
    geo.setAttribute("aVariant", new THREE.InstancedBufferAttribute(variant, 1));
    const mesh = new THREE.InstancedMesh(geo, fishMaterial(), count);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    const r = rng(91);
    const st = Array.from({ length: count }, (_, i) => {
      const a = (i / count) * Math.PI * 2;
      const home = new THREE.Vector3(Math.cos(a) * 0.4, 0.55 + r.range(0, 0.25), Math.sin(a) * 0.4);
      return {
        home,
        pos: home.clone(),
        vel: new THREE.Vector3(),
        target: home.clone(),
        state: "hovering" as "hovering" | "exploring" | "hiding",
        until: r.range(4, 9),
        lastThreat: -10,
        q: new THREE.Quaternion(),
        size: 0.22 * r.range(0.9, 1.1),
        yaw: r.range(0, 6.28),
      };
    });
    return { mesh, aSpeed, st, r };
  }, [count]);

  const tmp = useMemo(
    () => ({ ray: new THREE.Ray(), cp: new THREE.Vector3(), w: new THREE.Vector3(), m: new THREE.Matrix4(), q: new THREE.Quaternion(), s: new THREE.Vector3(), e: new THREE.Euler(), v: new THREE.Vector3() }),
    [],
  );
  // the anemone sits on the seabed under the spec anchor
  const anchorV = useMemo(() => {
    const ground = terrainHeight(room.origin.x + anchor[0], room.origin.z + anchor[2]) - room.origin.y;
    return new THREE.Vector3(anchor[0], Math.max(ground + 0.1, Math.min(anchor[1], ground + 0.4)), anchor[2]);
  }, [anchor, room.origin]);

  useRoomFrame((_, dt) => {
    const t = runtime.time;
    const mode = useApp.getState().mode;
    fish.mesh.visible = mode !== "mode.abyss";
    if (runtime.pointerActive) localRay(room, tmp.ray);
    fish.st.forEach((f, i) => {
      tmp.w.copy(f.pos).add(anchorV);
      if (runtime.pointerActive) {
        tmp.ray.closestPointToPoint(tmp.w, tmp.cp);
        if (tmp.cp.distanceTo(tmp.w) < 1.5) f.lastThreat = t;
      }
      const threatened = t - f.lastThreat < 2;
      if (threatened && f.state !== "hiding") {
        f.state = "hiding";
        f.target.set(f.home.x * 0.4, 0.22, f.home.z * 0.4);
      } else if (!threatened && f.state === "hiding") {
        f.state = "hovering";
        f.target.copy(f.home);
        f.until = t + fish.r.range(4, 9);
      } else if (f.state === "hovering" && t > f.until && mode !== "mode.calm") {
        f.state = "exploring";
        const a = fish.r.range(0, Math.PI * 2);
        const d = fish.r.range(0.8, radius);
        f.target.set(Math.cos(a) * d, fish.r.range(0.3, 1.6), Math.sin(a) * d);
      } else if (f.state === "exploring" && f.pos.distanceTo(f.target) < 0.3) {
        f.state = "hovering";
        f.target.copy(f.home);
        f.until = t + fish.r.range(4, 9);
      }
      const hiding = f.state === "hiding";
      const accel = hiding ? 6 : 1.0;
      const vmax = hiding ? 1.4 : f.state === "exploring" ? 0.7 : 0.25;
      tmp.v.copy(f.target).sub(f.pos);
      if (f.state === "hovering") tmp.v.y += Math.sin((t / 2.4) * Math.PI * 2 + i) * 0.06;
      f.vel.addScaledVector(tmp.v, accel * dt).multiplyScalar(Math.exp(-dt * (hiding ? 3 : 1.6)));
      if (f.vel.length() > vmax) f.vel.setLength(vmax);
      f.pos.addScaledVector(f.vel, dt * runtime.speed);
      const sp = f.vel.length();
      // heading: along velocity when moving, otherwise a gentle ±25° hover yaw
      if (sp > 0.08) f.yaw = Math.atan2(-f.vel.x, -f.vel.z);
      const yaw = f.yaw + (sp < 0.08 ? Math.sin((t / 2.4) * Math.PI * 2 + i * 2) * THREE.MathUtils.degToRad(25) * 0.5 : 0);
      tmp.e.set(THREE.MathUtils.clamp(f.vel.y * 1.5, -0.5, 0.5), yaw, 0, "YXZ");
      tmp.q.setFromEuler(tmp.e);
      f.q.slerp(tmp.q, Math.min(1, dt * 5));
      tmp.s.setScalar(f.size);
      tmp.m.compose(tmp.w, f.q, tmp.s);
      fish.mesh.setMatrixAt(i, tmp.m);
      (fish.aSpeed.array as Float32Array)[i] = 0.8 + sp * 3 + (hiding ? 1 : 0);
    });
    fish.mesh.instanceMatrix.needsUpdate = true;
    fish.aSpeed.needsUpdate = true;
  });

  return (
    <group>
      <group position={anchorV}>
        <mesh position={[0, -0.05, 0]} scale={[1.1, 0.35, 1.1]}>
          <sphereGeometry args={[0.9, 24, 12]} />
          <meshStandardMaterial color="#6b2f4e" roughness={0.7} />
        </mesh>
        <primitive object={anemone} />
      </group>
      <primitive object={fish.mesh} />
    </group>
  );
}
