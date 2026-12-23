"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { paths } from "@/spec";
import { patchMaterial } from "@/lib/materials";
import { runtime, useApp } from "@/state/store";
import { useRoom, useRoomFrame } from "../Room";
import { addGeometry, builder, finish, loft, membrane, sphere } from "./build";
import { PathFollower, curve1 } from "./path";

let geoCache: THREE.BufferGeometry | null = null;

function sharkGeometry() {
  if (geoCache) return geoCache;
  const b = builder();
  const L = 1;
  const w = curve1([
    [0, 0.008],
    [0.04, 0.036],
    [0.14, 0.075],
    [0.3, 0.092],
    [0.45, 0.088],
    [0.6, 0.066],
    [0.74, 0.038],
    [0.84, 0.022],
    [0.92, 0.016],
    [1, 0.008],
  ]);
  const h = curve1([
    [0, 0.008],
    [0.04, 0.04],
    [0.14, 0.08],
    [0.3, 0.104],
    [0.45, 0.1],
    [0.6, 0.078],
    [0.74, 0.048],
    [0.84, 0.03],
    [0.92, 0.022],
    [1, 0.01],
  ]);
  const y = curve1([
    [0, -0.012],
    [0.15, -0.004],
    [0.5, 0],
    [1, 0.012],
  ]);
  loft(b, L, { w, h, y, flat: (t) => (t < 0.35 ? 0.55 : 0.25) }, 56, 22, 0, 0.94);
  // first dorsal (falcate)
  membrane(
    b,
    [
      [-0.08, 0.085],
      [-0.01, 0.19],
      [0.035, 0.27],
      [0.06, 0.265],
      [0.05, 0.19],
      [0.11, 0.075],
    ],
    L,
    1,
  );
  // second dorsal + anal
  membrane(
    b,
    [
      [0.27, 0.035],
      [0.3, 0.085],
      [0.32, 0.08],
      [0.34, 0.03],
    ],
    L,
    1,
  );
  membrane(
    b,
    [
      [0.3, -0.03],
      [0.33, -0.07],
      [0.35, -0.065],
      [0.37, -0.025],
    ],
    L,
    1,
  );
  // heterocercal caudal
  membrane(
    b,
    [
      [0.4, 0.01],
      [0.48, 0.09],
      [0.57, 0.22],
      [0.6, 0.225],
      [0.56, 0.1],
      [0.52, 0.0],
      [0.56, -0.1],
      [0.545, -0.115],
      [0.46, -0.03],
    ],
    L,
    4,
  );
  // pectorals: swept, slightly drooped
  for (const s of [-1, 1]) {
    const shape = new THREE.Shape([
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.17, 0.1),
      new THREE.Vector2(0.2, 0.15),
      new THREE.Vector2(0.07, 0.1),
      new THREE.Vector2(0, 0.075),
    ]);
    const g = new THREE.ShapeGeometry(shape, 4);
    const m = new THREE.Matrix4()
      .makeTranslation(s * 0.07, -0.045, -0.2)
      .multiply(new THREE.Matrix4().makeRotationZ(s * -0.35))
      .multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2))
      .multiply(new THREE.Matrix4().makeScale(s, 1, 1));
    addGeometry(b, g, m, L, 3);
  }
  for (const s of [-1, 1]) sphere(b, [s * 0.045, 0.012, -0.385], [0.011, 0.011, 0.012], L, 2, 8);
  geoCache = finish(b);
  return geoCache;
}

const matCache = new Map<string, THREE.MeshStandardMaterial>();

function sharkMaterial(red?: THREE.IUniform<number>) {
  const key = red ? "sharkRed" : "shark";
  const hit = matCache.get(key);
  if (hit) return hit;
  const mat = patchMaterial(new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.42, metalness: 0.1, side: THREE.DoubleSide }), {
    key,
    caustics: 1.1,
    noise: true,
    uniforms: { uRed: red ?? { value: 0 } },
    varyings: "varying float vPart; varying float vT;",
    vertexHead: "attribute float aT; attribute float aPart; attribute float aSwim; attribute float aPhase;",
    vertexBegin: /* glsl */ `
      vPart = aPart; vT = aT;
      float k = 6.2831 * 0.95;
      float ph = aSwim;
      float tail = aT * aT;
      transformed.x += sin(aT * k - ph) * 0.075 * tail - sin(-ph) * 0.01;
      transformed.x -= sin(-ph + 0.6) * 0.012 * (1.0 - aT);
      if (aPart > 2.5 && aPart < 3.5) transformed.y += sin(ph * 0.5 + aPhase * 6.0) * 0.008 * abs(transformed.x) * 10.0;
    `,
    fragmentColor: /* glsl */ `
      float side = vCLocal.y - 0.004 + 0.01 * snoise(vCLocal * 18.0);
      vec3 top = vec3(0.24, 0.31, 0.36);
      vec3 belly = vec3(0.86, 0.89, 0.9);
      vec3 c = mix(belly, top, smoothstep(-0.018, 0.004, side));
      c *= 0.9 + 0.1 * snoise(vCLocal * 40.0);
      // gill slits
      float gill = step(-0.29, vCLocal.z) * step(vCLocal.z, -0.22) * smoothstep(0.004, 0.0, abs(fract(vCLocal.z * 90.0) - 0.5) * 0.02) * step(abs(vCLocal.y), 0.04);
      c *= 1.0 - gill * 0.6;
      if (vPart > 0.5 && vPart < 1.5 || vPart > 3.5) c = mix(top, top * 0.6, smoothstep(0.15, 0.25, abs(vCLocal.y)));
      if (vPart > 2.5 && vPart < 3.5) c = top * 0.9;
      if (vPart > 1.5 && vPart < 2.5) c = vec3(0.01);
      diffuseColor.rgb *= c;
    `,
    fragmentEmissive: /* glsl */ `
      vec3 Vv = normalize(cameraPosition - vCWorld);
      float rim = pow(1.0 - abs(dot(normalize(vCNormal), Vv)), 2.5);
      totalEmissiveRadiance += vec3(0.36, 0.79, 0.92) * rim * 0.12 * (1.0 - uHorror * 0.8);
      totalEmissiveRadiance += vec3(0.996, 0.294, 0.329) * rim * uRed * 1.6;
      if (vPart > 1.5 && vPart < 2.5) totalEmissiveRadiance += vec3(0.8, 0.95, 1.0) * (0.4 * uBio + 0.7 * uHorror);
    `,
  });
  matCache.set(key, mat);
  return mat;
}

/** A per-mesh swim phase lives in a constant attribute so the shared material keeps one program. */
function withSwim(phase: number) {
  const g = sharkGeometry().clone();
  const n = g.attributes.position.count;
  const swim = new THREE.Float32BufferAttribute(new Float32Array(n), 1).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute("aSwim", swim);
  g.setAttribute("aPhase", new THREE.Float32BufferAttribute(new Float32Array(n).fill(phase), 1));
  return { g, swim };
}

interface OceanProps {
  count?: number;
  seed?: number;
}

/** Open-water sharks on path.shark.deep with occasional approaches to the window. */
export function SharkPatrol({ count = 3, seed = 3 }: OceanProps) {
  const room = useRoom();
  const p = paths["path.shark.deep"];
  const sharks = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        const ph = (i / count + seed * 0.137) % 1;
        const f = new PathFollower(p.points, p.cycleSec * (0.9 + 0.2 * ((i * 0.37) % 1)), ph, 14);
        const { g, swim } = withSwim(ph);
        return {
          f,
          g,
          swim,
          scale: 2.6 * (0.85 + 0.25 * ((i * 0.61 + 0.3) % 1)),
          vOff: (i - 1) * 2.2,
          zOff: (i % 2) * -6,
          swimPh: ph * 10,
          approach: 0,
          approachTarget: 0,
          nextApproach: 20 + i * 9,
          until: 0,
          predator: new THREE.Vector3(1e4, 0, 0),
        };
      }),
    [count, seed, p],
  );
  const refs = useRef<(THREE.Mesh | null)[]>([]);
  const tmp = useMemo(() => ({ pos: new THREE.Vector3(), q: new THREE.Quaternion() }), []);
  const mat = useMemo(() => sharkMaterial(), []);

  useEffect(() => {
    for (const s of sharks) runtime.predators.push(s.predator);
    return () => {
      for (const s of sharks) {
        const i = runtime.predators.indexOf(s.predator);
        if (i >= 0) runtime.predators.splice(i, 1);
      }
    };
  }, [sharks]);

  useRoomFrame((_, dt) => {
    const t = runtime.time;
    const mode = useApp.getState().mode;
    sharks.forEach((s, i) => {
      const mesh = refs.current[i];
      if (!mesh) return;
      if (mode !== "mode.calm" && t > s.nextApproach && s.approachTarget === 0) {
        s.approachTarget = 1;
        s.until = t + 7;
      }
      if (s.approachTarget === 1 && (t > s.until || mode === "mode.calm")) {
        s.approachTarget = 0;
        s.nextApproach = t + 20 + ((Math.sin(t * 12.9 + i) + 1) / 2) * 25;
      }
      s.approach += (s.approachTarget - s.approach) * Math.min(1, dt * 0.5);
      const curv = s.f.pose(t, dt, tmp.pos, tmp.q, (_u, out) => {
        out.set(0, s.vOff, s.zOff);
      });
      // approach: drift toward the glass, never closer than 1 m
      tmp.pos.z = THREE.MathUtils.lerp(tmp.pos.z, -13.2, s.approach * 0.85);
      tmp.pos.y = THREE.MathUtils.lerp(tmp.pos.y, 3.2, s.approach * 0.6);
      mesh.position.copy(tmp.pos);
      mesh.quaternion.slerp(tmp.q, Math.min(1, dt * 2.5));
      const freq = (1 / 1.8) * (s.approach > 0.3 ? 1.25 : 1) * (Math.abs(curv) > 0.08 ? 1.1 : 1);
      s.swimPh += dt * runtime.speed * freq * Math.PI * 2;
      (s.swim.array as Float32Array).fill(s.swimPh);
      s.swim.needsUpdate = true;
      const vis = mode === "mode.abyss" ? (i === 0 ? 1 : 0) : 1;
      mesh.visible = vis > 0;
      s.predator.copy(tmp.pos).add(room.origin);
    });
  });

  return (
    <group>
      {sharks.map((s, i) => (
        <mesh
          key={i}
          ref={(el) => void (refs.current[i] = el)}
          geometry={s.g}
          material={mat}
          scale={s.scale}
          frustumCulled={false}
        />
      ))}
    </group>
  );
}

/** The fraud-exhibit shark: patrols inside tank.p02 and makes the anim.fraud.sharkPass on selection. */
export function TankShark({ red, passToken }: { red: THREE.IUniform<number>; passToken: { value: number } }) {
  const mesh = useRef<THREE.Mesh>(null);
  const mat = useMemo(() => sharkMaterial(red), [red]);
  const { g, swim } = useMemo(() => withSwim(0.3), []);
  const patrol = useMemo(() => {
    const p = paths["path.shark.patrol"];
    return new PathFollower(p.points, p.cycleSec, 0, 18);
  }, []);
  const pass = useMemo(() => {
    const p = paths["path.shark.fraudPass"];
    return new PathFollower(p.points, p.cycleSec, 0, 10, false);
  }, []);
  const st = useRef({ swim: 0, token: 0, passStart: -1, blend: 0 });
  const tmp = useMemo(() => ({ a: new THREE.Vector3(), qa: new THREE.Quaternion(), b: new THREE.Vector3(), qb: new THREE.Quaternion() }), []);

  useRoomFrame((_, dt) => {
    const m = mesh.current;
    if (!m) return;
    const s = st.current;
    const t = runtime.time;
    if (passToken.value !== s.token) {
      s.token = passToken.value;
      s.passStart = t + 0.6;
    }
    patrol.pose(t, dt, tmp.a, tmp.qa);
    let w = 0;
    if (s.passStart > 0) {
      const u = (t - s.passStart) / 6;
      if (u >= 1) s.passStart = -1;
      else if (u > 0) {
        const e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
        pass.poseAt(Math.min(0.999, e), dt, tmp.b, tmp.qb);
        w = Math.min(1, Math.sin(Math.PI * u) * 3);
      }
    }
    s.blend += (w - s.blend) * Math.min(1, dt * 4);
    if (s.blend > 0.001) {
      tmp.a.lerp(tmp.b, s.blend);
      tmp.qa.slerp(tmp.qb, s.blend);
    }
    m.position.copy(tmp.a);
    m.quaternion.slerp(tmp.qa, Math.min(1, dt * 5));
    s.swim += dt * runtime.speed * (1 / 1.4) * (1 + s.blend * 0.4) * Math.PI * 2;
    (swim.array as Float32Array).fill(s.swim);
    swim.needsUpdate = true;
  });

  return <mesh ref={mesh} geometry={g} material={mat} scale={0.85} frustumCulled={false} />;
}
