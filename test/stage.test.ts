// The stage as registered, and the GLSL it carries: the per-draw fetch budget
// (what a GPU watchdog sees), the precision guard, and decimals on every
// float constant written out from look.ts.

import { describe, expect, it } from "vitest";
import { HELPERS, PASS_GLSL, PASS_HELPERS, RIPPLE_TAPS, inlineGlsl } from "../src/glsl";
import { COMPUTED_KEYS, DEFAULTS, FOUND_KEY, MASK_TEXTURE, SKY_TEXTURE, STAGE_ID, STROKES_KEY, SLIDER_KEYS } from "../src/params";
import { resultSampler, skyStage } from "../src/stage";
import { fetchBudget, inlineFetches } from "./support/fetch-budget";

const stage = skyStage(true);

describe("the stage", () => {
  it("works on scene-linear values, on the image as edited up to it, ahead of Lens Blur", () => {
    expect(stage.id).toBe(STAGE_ID);
    expect(stage.phase).toBe("scene-linear");
    expect(stage.priority).toBeLessThan(30);
    expect(stage.reads).toBe("current");
    expect(stage.space).toEqual({ encoding: "linear", primaries: "rec709" });
    expect(stage.presetScope).toBe("per-image");
  });

  it("declares every slider, the computed values and the view", () => {
    expect(stage.uniforms.map((u) => u.key)).toEqual([...SLIDER_KEYS, ...COMPUTED_KEYS, FOUND_KEY, "view"]);
    for (const key of SLIDER_KEYS) expect(stage.uniforms.find((u) => u.key === key)?.default).toBe(DEFAULTS[key]);
    for (const key of [...COMPUTED_KEYS, FOUND_KEY]) expect(stage.uniforms.find((u) => u.key === key)?.computed).toBe(true);
  });

  it("takes the mask per photo and the sky by the variant its bag names, and carries both in presets and copies", () => {
    expect(stage.textures).toEqual([
      { key: MASK_TEXTURE, kind: "dynamic", perPhoto: true },
      { key: SKY_TEXTURE, kind: "dynamic" },
    ]);
    expect(stage.dataKeys).toEqual([SKY_TEXTURE, STROKES_KEY]);
  });

  it("rests at Amount 0 with Show mask off", () => {
    expect(stage.dormantWhen).toEqual({ amount: 0, view: 0 });
  });

  it("draws its reflection pass only from Reflection 0.5, reading every value it uses", () => {
    const [pass] = stage.passes ?? [];
    expect(stage.passes).toHaveLength(1);
    expect(pass.iterations).toEqual({ key: "reflection", max: 1 });
    expect(pass.channels).toBe(4);
    const declared = new Set(pass.uniforms?.map((u) => u.key));
    for (const name of ["amount", "exposure", "scale", "posX", "posY", "flip", "edge", "feather", "reflection", "ripple", "geo"]) {
      expect(declared.has(name)).toBe(true);
    }
    for (const name of ["oldSky", "newSky", "relightBrightness", "horizonBlend", "view"]) {
      expect(new RegExp(`\\b${name}\\b`).test(pass.glsl)).toBe(false);
    }
  });

  it("puts the new sky by where a pixel lies, on a Safelight that tells it", () => {
    expect(stage.glsl).toContain("slPlaceUv");
    const { glsl, helpers = "" } = skyStage(false);
    expect(glsl + helpers).not.toContain("slPlaceUv");
  });

  it("names the host's result sampler for the stage", () => {
    expect(resultSampler(STAGE_ID)).toMatch(/^u_[0-9a-z]{1,4}_stageResult$/);
    expect(stage.glsl).toContain(resultSampler(STAGE_ID));
  });
});

describe("the GLSL", () => {
  it("keeps the reflection pass within 3 fetches per ripple tap and a few more", () => {
    // The counter is an upper bound: it charges the presence checks and the
    // sky's textureSize too.
    expect(fetchBudget(PASS_GLSL, PASS_HELPERS)).toBeLessThanOrEqual(3 * (2 * RIPPLE_TAPS + 1) + 6);
  });

  it("reads five fetches inline", () => {
    expect(inlineFetches(inlineGlsl("u_x_stageResult", true), HELPERS)).toBe(5);
  });

  it("leads the pass helpers with highp ints", () => {
    expect(PASS_HELPERS.startsWith("precision highp int;")).toBe(true);
  });

  it("writes every float constant with a decimal point", () => {
    const src = [PASS_GLSL, PASS_HELPERS, HELPERS, inlineGlsl("u_x_stageResult", true)].join("\n");
    expect(src).not.toMatch(/\b(?:float|const float)\s+\w+\s*=\s*-?\d+\s*;/);
    expect(src).not.toMatch(/\d\.\d*e[+-]?\d+(?![\d.])/);
    expect(src).not.toMatch(/NaN|Infinity|undefined/);
  });
});
