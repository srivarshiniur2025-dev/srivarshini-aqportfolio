"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { Bloom, EffectComposer, Noise, ToneMapping, Vignette } from "@react-three/postprocessing";
import { BlendFunction, Effect, ToneMappingMode } from "postprocessing";
import { useMemo } from "react";
import * as THREE from "three";
import { live, U } from "@/lib/atmosphere";
import { runtime, useApp } from "@/state/store";

const MAX_RIPPLES = 6;

const FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uExposure;
  uniform float uSaturation;
  uniform vec3 uGrade;
  uniform float uTunnel;
  uniform float uHorror;
  uniform float uBio;
  uniform float uAspect;
  uniform float uWobble;
  uniform vec3 uRipples[${MAX_RIPPLES}];

  vec2 rippleOffset(vec2 uv) {
    vec2 off = vec2(0.0);
    for (int i = 0; i < ${MAX_RIPPLES}; i++) {
      vec3 r = uRipples[i];
      if (r.z < 0.0 || r.z > 2.2) continue;
      vec2 d = (uv - r.xy) * vec2(uAspect, 1.0);
      float dist = length(d);
      float front = r.z * 0.32;
      float ring = sin((dist - front) * 70.0) * exp(-r.z * 2.0) * smoothstep(0.09, 0.0, abs(dist - front));
      off += normalize(d + 1e-5) / vec2(uAspect, 1.0) * ring * 0.006;
    }
    return off;
  }

  void mainUv(inout vec2 uv) {
    // gentle refraction of the water column; stronger through tunnel glass
    float w = uWobble * (1.0 + uTunnel * 1.5);
    uv += vec2(sin(uv.y * 23.0 + uTime * 0.9), cos(uv.x * 19.0 + uTime * 0.7)) * 0.00035 * w;
    uv += rippleOffset(uv);
  }

  void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
    vec2 c = uv - 0.5;
    float edge = dot(c, c);
    // chromatic fringe toward the edges (stronger in abyss mode)
    float ca = (0.00045 + uHorror * 0.0012) * edge * 4.0;
    vec3 col = inputColor.rgb;
    col.r = texture2D(inputBuffer, uv + c * ca).r;
    col.b = texture2D(inputBuffer, uv - c * ca).b;
    col *= uExposure;
    float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col = mix(vec3(l), col, uSaturation);
    col *= uGrade;
    // abyss: a slow, uneasy breathing of the edges
    col *= 1.0 - uHorror * edge * (0.9 + 0.25 * sin(uTime * 0.7));
    outputColor = vec4(col, inputColor.a);
  }
`;

class UnderwaterEffect extends Effect {
  constructor() {
    super("UnderwaterEffect", FRAG, {
      blendFunction: BlendFunction.NORMAL,
      uniforms: new Map<string, THREE.Uniform>([
        ["uTime", new THREE.Uniform(0)],
        ["uExposure", new THREE.Uniform(1.05)],
        ["uSaturation", new THREE.Uniform(1)],
        ["uGrade", new THREE.Uniform(new THREE.Color(1, 1, 1))],
        ["uTunnel", new THREE.Uniform(0)],
        ["uHorror", new THREE.Uniform(0)],
        ["uBio", new THREE.Uniform(0)],
        ["uAspect", new THREE.Uniform(1)],
        ["uWobble", new THREE.Uniform(1)],
        ["uRipples", new THREE.Uniform(Array.from({ length: MAX_RIPPLES }, () => new THREE.Vector3(0, 0, -1)))],
      ]),
    });
  }
}

export default function Effects() {
  const quality = useApp((s) => s.quality);
  const reduced = useApp((s) => s.reducedMotion);
  const size = useThree((s) => s.size);
  const effect = useMemo(() => new UnderwaterEffect(), []);

  useFrame((state) => {
    const u = effect.uniforms;
    u.get("uTime")!.value = state.clock.elapsedTime;
    u.get("uExposure")!.value = live.exposure;
    u.get("uSaturation")!.value = live.saturation;
    (u.get("uGrade")!.value as THREE.Color).copy(live.grade);
    u.get("uTunnel")!.value = runtime.tunnelFactor;
    u.get("uHorror")!.value = U.uHorror.value;
    u.get("uBio")!.value = U.uBio.value;
    u.get("uAspect")!.value = size.width / Math.max(1, size.height);
    u.get("uWobble")!.value = reduced ? 0 : 1;
    const arr = u.get("uRipples")!.value as THREE.Vector3[];
    const now = performance.now() / 1000;
    for (let i = 0; i < MAX_RIPPLES; i++) {
      const r = runtime.ripples[runtime.ripples.length - 1 - i];
      if (r && !reduced) arr[i].set(r.x, r.y, now - r.t);
      else arr[i].set(0, 0, -1);
    }
    while (runtime.ripples.length && now - runtime.ripples[0].t > 2.5) runtime.ripples.shift();
  });

  return (
    <EffectComposer multisampling={quality === "high" ? 4 : quality === "medium" ? 2 : 0} enableNormalPass={false}>
      <primitive object={effect} />
      <Bloom
        mipmapBlur
        intensity={quality === "low" ? 0.28 : 0.38}
        luminanceThreshold={0.86}
        luminanceSmoothing={0.18}
        levels={quality === "low" ? 4 : 5}
      />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <Vignette offset={0.34} darkness={0.36} />
      <Noise opacity={0.012} premultiply blendFunction={BlendFunction.SOFT_LIGHT} />
    </EffectComposer>
  );
}
