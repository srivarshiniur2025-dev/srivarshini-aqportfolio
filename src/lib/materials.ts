import * as THREE from "three";
import { U } from "./atmosphere";
import { CAUSTICS, NOISE } from "./glsl";

export interface Patch {
  key: string;
  uniforms?: Record<string, THREE.IUniform>;
  varyings?: string;
  vertexHead?: string;
  /** runs after begin_vertex: modify `transformed` (object space). `position`, `normal`, `uv` available */
  vertexBegin?: string;
  /** runs after project_vertex */
  vertexEnd?: string;
  fragmentHead?: string;
  /** runs after color_fragment: modify `diffuseColor` */
  fragmentColor?: string;
  /** runs after emissivemap_fragment: add to `totalEmissiveRadiance` */
  fragmentEmissive?: string;
  /** runs at the end: modify gl_FragColor */
  fragmentEnd?: string;
  /** caustic light projected from the surface on upward-facing surfaces */
  caustics?: number;
  noise?: boolean;
}

/**
 * Injects shared world-position varyings, caustics and per-material GLSL into a built-in
 * three.js lit material so creatures keep PBR lighting, fog and tone mapping.
 */
export function patchMaterial<T extends THREE.Material>(mat: T, patch: Patch): T {
  const uniforms: Record<string, THREE.IUniform> = { ...patch.uniforms, uTime: U.uTime, uCaustic: U.uCaustic, uEmissive: U.uEmissive, uBio: U.uBio, uHorror: U.uHorror, uWhaleShadow: U.uWhaleShadow };
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    const decl = Object.keys(uniforms)
      .map((k) => {
        const v = uniforms[k].value;
        const type =
          typeof v === "number"
            ? "float"
            : v instanceof THREE.Color || v instanceof THREE.Vector3
              ? "vec3"
              : v instanceof THREE.Vector2
                ? "vec2"
                : v instanceof THREE.Vector4
                  ? "vec4"
                  : v instanceof THREE.Texture
                    ? "sampler2D"
                    : "float";
        return `uniform ${type} ${k};`;
      })
      .join("\n");
    const varyings = `varying vec3 vCWorld; varying vec3 vCNormal; varying vec3 vCLocal;\n${patch.varyings ?? ""}`;
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>\n${decl}\n${varyings}\n${patch.noise ? NOISE : ""}\n${patch.vertexHead ?? ""}`,
      )
      .replace("#include <begin_vertex>", `#include <begin_vertex>\nvCLocal = position;\n${patch.vertexBegin ?? ""}`)
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>
        {
          vec4 cw = vec4(transformed, 1.0);
          vec3 cn = objectNormal;
          #ifdef USE_INSTANCING
            cw = instanceMatrix * cw;
            cn = mat3(instanceMatrix) * cn;
          #endif
          cw = modelMatrix * cw;
          vCWorld = cw.xyz;
          vCNormal = normalize(mat3(modelMatrix) * cn);
        }
        ${patch.vertexEnd ?? ""}`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>\n${decl}\n${varyings}\n${patch.noise ? NOISE : ""}\n${CAUSTICS}\n${patch.fragmentHead ?? ""}`,
      )
      .replace("#include <color_fragment>", `#include <color_fragment>\n${patch.fragmentColor ?? ""}`)
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        ${
          patch.caustics
            ? `{
          float cst = caustics(vCWorld, uTime) * smoothstep(-0.15, 0.85, vCNormal.y) * uCaustic * ${patch.caustics.toFixed(3)} * (1.0 - 0.6 * uWhaleShadow);
          totalEmissiveRadiance += diffuseColor.rgb * cst * vec3(0.55, 0.92, 1.0);
        }`
            : ""
        }
        ${patch.fragmentEmissive ?? ""}`,
      )
      .replace("#include <dithering_fragment>", `#include <dithering_fragment>\n${patch.fragmentEnd ?? ""}`);
  };
  mat.customProgramCacheKey = () => patch.key;
  return mat;
}

/** Builds a ShaderMaterial that participates in scene fog. Shaders must use the FOG_* markers. */
export function foggedShader(params: THREE.ShaderMaterialParameters & { uniforms: Record<string, THREE.IUniform> }) {
  return new THREE.ShaderMaterial({
    ...params,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...params.uniforms },
    fog: true,
  });
}

// preprocessor directives must sit on their own line, even inside one-line shader strings
export const FOG_VERT_HEAD = "\n#include <fog_pars_vertex>\n";
export const FOG_VERT = "\n#include <fog_vertex>\n";
export const FOG_FRAG_HEAD = "\n#include <fog_pars_fragment>\n";
export const FOG_FRAG = "\n#include <fog_fragment>\n";

export function color(hex: string) {
  return new THREE.Color(hex);
}
