"use client";

import { useMemo } from "react";
import * as THREE from "three";
import { patchMaterial } from "@/lib/materials";
import { fbm2, terrainHeight, TERRAIN_BOUNDS } from "@/lib/terrain";
import { rng } from "@/lib/random";
import { U } from "@/lib/atmosphere";

function buildTerrain() {
  const W = TERRAIN_BOUNDS.halfWidth * 2;
  const L = TERRAIN_BOUNDS.zMax - TERRAIN_BOUNDS.zMin;
  const g = new THREE.PlaneGeometry(W, L, 150, 430);
  g.rotateX(-Math.PI / 2);
  g.translate(0, 0, (TERRAIN_BOUNDS.zMax + TERRAIN_BOUNDS.zMin) / 2);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const sand = new THREE.Color("#3b5560");
  const sandDeep = new THREE.Color("#1f3540");
  const rock = new THREE.Color("#1F2935");
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = terrainHeight(x, z);
    pos.setY(i, h);
    const wall = THREE.MathUtils.smoothstep(Math.abs(x), 20, 60);
    const n = fbm2(x * 0.08, z * 0.08) * 0.5 + 0.5;
    c.copy(sand).lerp(sandDeep, n * 0.6).lerp(rock, Math.min(1, wall * 1.2 + n * 0.15));
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
}

function rockGeometry(seed: number) {
  const g = new THREE.IcosahedronGeometry(1, 3);
  const r = rng(seed);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const ox = r.range(0, 100);
  const sx = r.range(0.8, 1.4);
  const sy = r.range(0.45, 0.85);
  for (let i = 0; i < pos.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(pos, i);
    const n = fbm2(v.x * 1.6 + ox, v.y * 1.6 + v.z * 1.3, 4);
    const strata = Math.sin(v.y * 9 + n * 3) * 0.03;
    v.multiplyScalar(1 + n * 0.35 + strata);
    v.x *= sx;
    v.y *= sy;
    if (v.y < -0.2) v.y = -0.2 + (v.y + 0.2) * 0.3;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

export function Seabed() {
  const { geo, mat } = useMemo(() => {
    const geo = buildTerrain();
    const mat = patchMaterial(
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }),
      {
        key: "seabed",
        caustics: 1.25,
        noise: true,
        fragmentColor: /* glsl */ `
          float rip = sin(vCWorld.x * 2.1 + snoise(vCWorld * 0.35) * 2.5) * 0.5 + 0.5;
          float grain = hash12(floor(vCWorld.xz * 18.0));
          diffuseColor.rgb *= 0.82 + rip * 0.16 * smoothstep(0.6, 1.0, vCNormal.y) + grain * 0.06;
        `,
        fragmentEmissive: /* glsl */ `
          // faint bioluminescent specks in the sand
          float sp = step(0.9965, hash12(floor(vCWorld.xz * 6.0)));
          float tw = 0.5 + 0.5 * sin(uTime * 2.0 + hash12(floor(vCWorld.xz * 6.0)) * 40.0);
          totalEmissiveRadiance += vec3(0.3, 0.9, 1.0) * sp * tw * (0.15 + uBio * 2.2);
        `,
      },
    );
    return { geo, mat };
  }, []);
  return <mesh geometry={geo} material={mat} receiveShadow frustumCulled={false} />;
}

export function Rocks() {
  const meshes = useMemo(() => {
    const out: THREE.InstancedMesh[] = [];
    const r = rng(7001);
    const mat = patchMaterial(new THREE.MeshStandardMaterial({ color: "#2a3640", roughness: 0.92, metalness: 0.02 }), {
      key: "rock",
      caustics: 1.1,
      noise: true,
      fragmentColor: /* glsl */ `
        float n = snoise(vCWorld * 0.9) * 0.5 + 0.5;
        float moss = smoothstep(0.35, 0.9, vCNormal.y) * smoothstep(0.35, 0.75, n);
        diffuseColor.rgb = mix(diffuseColor.rgb * (0.7 + n * 0.5), vec3(0.12, 0.26, 0.22), moss * 0.7);
      `,
    });
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();
    for (let v = 0; v < 3; v++) {
      const geo = rockGeometry(900 + v * 17);
      const count = 150;
      const im = new THREE.InstancedMesh(geo, mat, count);
      for (let i = 0; i < count; i++) {
        let x = 0;
        let z = 0;
        do {
          x = r.range(-95, 95);
          z = r.range(TERRAIN_BOUNDS.zMin + 20, TERRAIN_BOUNDS.zMax - 20);
        } while (Math.abs(x) < 9);
        const big = Math.abs(x) > 30 ? r.range(2.5, 7) : r.range(0.5, 2.6);
        s.set(big * r.range(0.8, 1.3), big * r.range(0.6, 1.1), big * r.range(0.8, 1.3));
        p.set(x, terrainHeight(x, z) - big * 0.15, z);
        e.set(r.range(-0.15, 0.15), r.range(0, Math.PI * 2), r.range(-0.15, 0.15));
        q.setFromEuler(e);
        m4.compose(p, q, s);
        im.setMatrixAt(i, m4);
      }
      im.instanceMatrix.needsUpdate = true;
      im.computeBoundingSphere();
      im.frustumCulled = false;
      out.push(im);
    }
    return out;
  }, []);
  return (
    <>
      {meshes.map((m, i) => (
        <primitive key={i} object={m} />
      ))}
    </>
  );
}

/** Kelp forest: instanced swaying blades along the canyon walls and in room planters. */
export function Kelp({ positions, count = 420, scale = 1 }: { positions?: THREE.Vector3[]; count?: number; scale?: number }) {
  const mesh = useMemo(() => {
    const blade = new THREE.PlaneGeometry(0.55, 1, 2, 24);
    blade.translate(0, 0.5, 0);
    const blade2 = blade.clone().rotateY(Math.PI / 2);
    const geo = new THREE.BufferGeometry();
    const merged = [blade, blade2];
    const posArr: number[] = [];
    const uvArr: number[] = [];
    const normArr: number[] = [];
    const idx: number[] = [];
    let off = 0;
    for (const b of merged) {
      const bp = b.attributes.position.array;
      const bu = b.attributes.uv.array;
      const bn = b.attributes.normal.array;
      posArr.push(...bp);
      uvArr.push(...bu);
      normArr.push(...bn);
      const bi = b.index!.array;
      for (let i = 0; i < bi.length; i++) idx.push(bi[i] + off);
      off += b.attributes.position.count;
    }
    geo.setAttribute("position", new THREE.Float32BufferAttribute(posArr, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvArr, 2));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(normArr, 3));
    geo.setIndex(idx);

    const n = positions ? positions.length : count;
    const phase = new Float32Array(n);
    const mat = patchMaterial(
      new THREE.MeshStandardMaterial({ color: "#4f7a3a", roughness: 0.7, side: THREE.DoubleSide, alphaTest: 0.5 }),
      {
        key: "kelp",
        caustics: 0.6,
        uniforms: { uRayO: U.uPointerWorld },
        varyings: "varying vec2 vKUv; varying float vKPhase;",
        vertexHead: "attribute float aPhase;",
        vertexBegin: /* glsl */ `
          vKUv = uv; vKPhase = aPhase;
          float h = uv.y;
          float sway = sin(uTime * 0.7 + aPhase * 6.28 + h * 2.4) * 0.55 + sin(uTime * 1.3 + aPhase * 3.0 + h * 5.0) * 0.12;
          transformed.x += sway * pow(h, 1.6) * 0.9;
          transformed.z += cos(uTime * 0.5 + aPhase * 4.0 + h * 1.7) * pow(h, 1.6) * 0.45;
        `,
        fragmentColor: /* glsl */ `
          float v = vKUv.y;
          float lobes = 0.55 + 0.45 * sin(v * 46.0 + vKPhase * 10.0);
          float w = mix(0.18, 0.95, smoothstep(0.0, 0.25, v)) * lobes * (1.0 - smoothstep(0.92, 1.0, v));
          if (abs(vKUv.x - 0.5) * 2.0 > w) discard;
          diffuseColor.rgb = mix(vec3(0.16, 0.24, 0.1), vec3(0.62, 0.62, 0.22), v);
          diffuseColor.rgb *= 0.75 + 0.25 * sin(vKUv.x * 30.0);
        `,
        fragmentEmissive: /* glsl */ `
          // translucency where light falls through the blade
          totalEmissiveRadiance += diffuseColor.rgb * 0.18 * (0.5 + 0.5 * vKUv.y);
          totalEmissiveRadiance += vec3(0.2, 1.0, 0.6) * uBio * 0.25 * step(0.97, fract(vKUv.y * 12.0 + vKPhase));
        `,
      },
    );
    const im = new THREE.InstancedMesh(geo, mat, n);
    const r = rng(4242 + n);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      if (positions) p.copy(positions[i]);
      else {
        let x = 0;
        let z = 0;
        do {
          x = r.range(-70, 70);
          z = r.range(TERRAIN_BOUNDS.zMin + 20, TERRAIN_BOUNDS.zMax - 30);
        } while (Math.abs(x) < 16);
        p.set(x, terrainHeight(x, z) - 0.2, z);
      }
      const h = (positions ? r.range(2.2, 4.2) : r.range(5, 14)) * scale;
      s.set(r.range(0.8, 1.4), h, r.range(0.8, 1.4));
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r.range(0, Math.PI));
      m4.compose(p, q, s);
      im.setMatrixAt(i, m4);
      phase[i] = r.next();
    }
    geo.setAttribute("aPhase", new THREE.InstancedBufferAttribute(phase, 1));
    im.instanceMatrix.needsUpdate = true;
    im.frustumCulled = false;
    return im;
  }, [positions, count, scale]);
  return <primitive object={mesh} />;
}
