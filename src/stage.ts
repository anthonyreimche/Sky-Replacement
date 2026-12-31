// Sky Replacement, a Safelight extension (GPL-3.0-or-later).
// The processing stage. The new sky is light in the scene, so the stage works
// on scene-linear values, early in the scene-linear phase (ahead of Lens Blur,
// which then blurs the new sky as it would the old), on the image as edited
// up to it. Its pass draws only while Reflection is at least 0.5; the stage
// is left out while Amount and Show mask are off.

import { HELPERS, PASS_GLSL, PASS_HELPERS, inlineGlsl } from "./glsl";
import { DEFAULTS, FOUND_KEY, FULL_NAMES, MASK_TEXTURE, RANGES, SKY_TEXTURE, STAGE_ID, STROKES_KEY, type SliderKey } from "./params";
import type { ProcessingStageContribution, UniformDeclaration } from "./safelight";

/** The host's name for a stage's prepass result sampler: `u_` and the first
 *  four base-36 digits of the stage id's hash (core's shader-compiler.ts). */
export function resultSampler(stageId: string): string {
  let h = 0;
  for (let i = 0; i < stageId.length; i++) h = ((h << 5) - h + stageId.charCodeAt(i)) | 0;
  return `u_${(h >>> 0).toString(36).slice(0, 4)}_stageResult`;
}

const slider = (key: SliderKey): UniformDeclaration => ({
  key,
  glslType: "float",
  default: DEFAULTS[key],
  range: { min: RANGES[key].min, max: RANGES[key].max, step: RANGES[key].step },
  label: FULL_NAMES[key],
});

const computed = (key: string, label: string): UniformDeclaration => ({ key, glslType: "vec4", default: [0, 0, 0, 0], label, computed: true });

const GEO = computed("geo", "Horizon");

const UNIFORMS: UniformDeclaration[] = [
  ...(Object.keys(DEFAULTS) as SliderKey[]).map(slider),
  GEO,
  computed("oldSky", "Photo's sky colour"),
  computed("newSky", "New sky colour"),
  { key: FOUND_KEY, glslType: "float", default: 0, computed: true },
  { key: "view", glslType: "float", default: 0 },
];

const PASS_KEYS: SliderKey[] = ["amount", "exposure", "scale", "posX", "posY", "flip", "edge", "feather", "reflection", "ripple"];

/** `places`: whether Safelight tells a stage where a pixel past the photo's
 *  edge lies (slPlaceUv, 3.3.1). A stage naming it doesn't build on one that
 *  doesn't. */
export function skyStage(places: boolean): ProcessingStageContribution {
  return {
    id: STAGE_ID,
    name: "Sky Replacement",
    phase: "scene-linear",
    priority: 20,
    reads: "current",
    space: { encoding: "linear", primaries: "rec709" },
    glsl: inlineGlsl(resultSampler(STAGE_ID), places),
    helpers: HELPERS,
    uniforms: UNIFORMS,
    textures: [
      { key: MASK_TEXTURE, kind: "dynamic", perPhoto: true },
      { key: SKY_TEXTURE, kind: "dynamic" },
    ],
    passes: [
      {
        channels: 4,
        glsl: PASS_GLSL,
        helpers: PASS_HELPERS,
        iterations: { key: "reflection", max: 1 },
        uniforms: [...PASS_KEYS.map(slider), GEO],
      },
    ],
    dormantWhen: { amount: 0, view: 0 },
    presetScope: "per-image",
    dataKeys: [SKY_TEXTURE, STROKES_KEY],
  };
}
