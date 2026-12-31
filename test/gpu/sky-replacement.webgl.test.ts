// The stage on the real renderer. Run via `npm run test:gpu` (run.cjs copies
// this file into a SafeLight checkout and runs it under its headless Chromium +
// SwiftShader rig). What the CPU suite cannot check:
//  - the pass and the inline compile with the host's namespacing, and read
//    the per-photo mask and the bag-named sky texture;
//  - at rest, and without a mask or a sky, the photo is untouched;
//  - the new sky, the relit land and the reflected water are what look.ts
//    says, on a flat sky where sampling can't differ;
//  - Flip mirrors the sky, and Show mask tints the sky and the water;
//  - one frame at 4096 px finishes.
//
// The timings it prints are SwiftShader (CPU) numbers.

import { describe, expect, it } from "vitest";
import { skyTexture } from "@sr/library/texture";
import { compositePixel, reflectionAt, relightGain, srgbToLinear } from "@sr/look";
import { newSkyMean } from "@sr/means";
import { DEFAULTS, MASK_TEXTURE, PARAM, SKY_TEXTURE, STAGE_ID, type Params } from "@sr/params";
import { maskTexture, type SkyMask } from "@sr/seg/mask";
import { skyStage } from "@sr/stage";
import { CURRENT_PROCESS_VERSION } from "@/catalog/process-version";
import type { ProcessingStageContribution, StageTextureData } from "@/extensions/types";
import { OPEN_PROBE, builtinStages, floatImage, identityParams, withRenderer, type Frame } from "@/rendering/webgl/webgl.test-support";

const MASK = `${STAGE_ID}.${MASK_TEXTURE}`;
const SKY_ID = "5ea0".repeat(8);
const SKY = `${STAGE_ID}.${SKY_TEXTURE}#${SKY_ID}`;
const LINEAR = { encoding: "linear", primaries: "rec709" } as const;
declare const __CORE_PLACES__: boolean;
const PLACES = __CORE_PLACES__;
const W = 240;
const H = 160;
/** Sky above row 80, land to row 100, water below. */
const HORIZON_ROW = 80;
const WATER_ROW = 100;

type Rgb = [number, number, number];

const OLD_SKY: Rgb = [0.6, 0.7, 0.9];
const LAND: Rgb = [0.1, 0.2, 0.05];
const WATER: Rgb = [0.3, 0.35, 0.45];
/** The new sky, sRGB: a warm evening. */
const NEW_SRGB = [230, 140, 90];
const NEW_LIN: Rgb = [srgbToLinear(230 / 255), srgbToLinear(140 / 255), srgbToLinear(90 / 255)];

function scene(w: number, h: number) {
  const hz = (HORIZON_ROW / H) * h;
  const wr = (WATER_ROW / H) * h;
  return floatImage(w, h, (_x, y) => (y < hz ? OLD_SKY : y < wr ? LAND : WATER));
}

function maskOf(w: number, h: number): SkyMask {
  const sky = new Float32Array(w * h);
  const water = new Float32Array(w * h);
  sky.fill(1, 0, Math.round((HORIZON_ROW / H) * h) * w);
  water.fill(1, Math.round((WATER_ROW / H) * h) * w);
  return { width: w, height: h, sky, water };
}

/** A 64 × 32 sky: flat, or with its red running left to right. */
function skyImage(gradient = false): StageTextureData {
  const w = 64;
  const h = 32;
  const data = new Uint8ClampedArray(4 * w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.set([gradient ? Math.round((255 * x) / (w - 1)) : NEW_SRGB[0], NEW_SRGB[1], NEW_SRGB[2], 255], 4 * (y * w + x));
  return skyTexture({ data, width: w, height: h });
}

const GEO = [W / H, HORIZON_ROW / H, WATER_ROW / H, 1];

function bag(over: Partial<Params> = {}): Record<string, unknown> {
  const params = { ...DEFAULTS, amount: 100, exposure: 0.5, ...over };
  const newSky = newSkyMean(
    { data: new Uint8ClampedArray([...NEW_SRGB, 255]), width: 1, height: 1 },
    maskOf(W, H),
    { aspect: GEO[0], horizon: GEO[1], skyAspect: 2, scale: params.scale, posX: params.posX, posY: params.posY, flip: params.flip > 0.5 },
  );
  if (!newSky) throw new Error("no new sky mean");
  return {
    ...Object.fromEntries(Object.entries(params).map(([k, v]) => [PARAM[k as keyof Params], v])),
    [PARAM.geo]: GEO,
    [PARAM.oldSky]: [...OLD_SKY, 1],
    [PARAM.newSky]: [...newSky, 1],
    [PARAM.sky]: SKY_ID,
  };
}

interface Run {
  bag: Record<string, unknown>;
  textures?: Record<string, StageTextureData>;
  w?: number;
  h?: number;
  withStage?: boolean;
  /** Geometry stages ahead of it. */
  geometry?: ProcessingStageContribution[];
  straighten?: number;
  places?: boolean;
}

function render(runs: Record<string, Run>): Record<string, Frame> {
  const frames: Record<string, Frame> = {};
  for (const [name, run] of Object.entries(runs)) {
    const w = run.w ?? W;
    const h = run.h ?? H;
    const stages = [...builtinStages(), ...(run.geometry ?? []), ...(run.withStage === false ? [] : [skyStage(run.places ?? PLACES)])];
    withRenderer({ stages, pipeline: OPEN_PROBE }, (r) => {
      r.setImage(scene(w, h));
      r.setParams(identityParams({ processVersion: CURRENT_PROCESS_VERSION, straighten: run.straighten ?? 0 }));
      r.setStageTextures(run.textures ?? { [MASK]: maskTexture(maskOf(w, h), 1), [SKY]: skyImage() });
      r.setContributedParams(run.bag);
      const t0 = performance.now();
      const f = r.readFloatFrame("scene", Infinity, LINEAR);
      if (!f) throw new Error(`no frame for ${name}`);
      console.log(`[sky-replacement gpu] ${name}: ${w}×${h} in ${(performance.now() - t0).toFixed(0)} ms`);
      frames[name] = f;
    });
  }
  return frames;
}

const px = (f: Frame, x: number, y: number): Rgb => {
  const i = 4 * (y * f.width + x);
  return [f.data[i], f.data[i + 1], f.data[i + 2]];
};

const worstDiff = (a: Frame, b: Frame) => {
  let worst = 0;
  for (let i = 0; i < a.data.length; i++) worst = Math.max(worst, Math.abs(a.data[i] - b.data[i]));
  return worst;
};

const near = (got: Rgb, want: readonly number[], tol: number) => got.forEach((v, i) => expect(Math.abs(v - want[i])).toBeLessThan(tol));

const paramsOf = (b: Record<string, unknown>): Params => ({ ...DEFAULTS, ...Object.fromEntries(Object.keys(DEFAULTS).map((k) => [k, b[PARAM[k as keyof Params]]])) }) as Params;

describe("Sky Replacement on the GPU", () => {
  const on = bag();
  const frames = render({
    without: { bag: {}, withStage: false },
    rest: { bag: { ...on, [PARAM.amount]: 0 } },
    replaced: { bag: on },
    noMask: { bag: on, textures: { [SKY]: skyImage() } },
    noSky: { bag: on, textures: { [MASK]: maskTexture(maskOf(W, H), 1) } },
    noReflection: { bag: bag({ reflection: 0 }) },
    flipped: { bag: bag({ flip: 1 }), textures: { [MASK]: maskTexture(maskOf(W, H), 1), [SKY]: skyImage(true) } },
    straight: { bag: bag({ flip: 0 }), textures: { [MASK]: maskTexture(maskOf(W, H), 1), [SKY]: skyImage(true) } },
    view: { bag: { ...on, [PARAM.amount]: 0, [PARAM.view]: 1 } },
  });
  const p = paramsOf(on);
  const newSky = (on[PARAM.newSky] as number[]).slice(0, 3) as Rgb;
  const relight = relightGain(OLD_SKY, newSky, p);

  it("leaves the photo as it was at rest, and without a mask or a sky", () => {
    expect(worstDiff(frames.rest, frames.without)).toBeLessThan(2e-6);
    expect(worstDiff(frames.noMask, frames.without)).toBeLessThan(2e-6);
    expect(worstDiff(frames.noSky, frames.without)).toBeLessThan(2e-6);
  });

  it("puts the new sky, at Sky exposure, in the sky", () => {
    const want = compositePixel({ lin: OLD_SKY, v: 20.5 / H, sky: NEW_LIN, mask: 1, horizon: GEO[1], relight, reflection: null, params: p });
    near(px(frames.replaced, 120, 20), want, 2e-3);
  });

  it("relights the land toward the new sky", () => {
    const want = compositePixel({ lin: LAND, v: 90.5 / H, sky: NEW_LIN, mask: 0, horizon: GEO[1], relight, reflection: null, params: p });
    near(px(frames.replaced, 120, 90), want, 2e-3);
    expect(px(frames.replaced, 120, 90)[0] / LAND[0]).toBeGreaterThan(px(frames.replaced, 120, 90)[2] / LAND[2]);
  });

  it("turns the water's reflection of the old sky into one of the new", () => {
    const reflection = reflectionAt({ oldSky: OLD_SKY, newSky: NEW_LIN, skyAtMirror: 1, water: 1, params: p });
    const want = compositePixel({ lin: WATER, v: 130.5 / H, sky: NEW_LIN, mask: 0, horizon: GEO[1], relight, reflection, params: p });
    near(px(frames.replaced, 120, 130), want, 3e-3);
    const plain = compositePixel({ lin: WATER, v: 130.5 / H, sky: NEW_LIN, mask: 0, horizon: GEO[1], relight, reflection: null, params: p });
    near(px(frames.noReflection, 120, 130), plain, 2e-3);
  });

  it("mirrors the sky with Flip", () => {
    const [l, r] = [px(frames.straight, 10, 20)[0], px(frames.straight, 230, 20)[0]];
    const [fl, fr] = [px(frames.flipped, 10, 20)[0], px(frames.flipped, 230, 20)[0]];
    expect(r).toBeGreaterThan(l);
    expect(fl).toBeGreaterThan(fr);
    expect(Math.abs(fl - r)).toBeLessThan(0.02);
  });

  it("shows the mask: blue over the sky, green over the water, the land as it was", () => {
    const sky = px(frames.view, 120, 20);
    expect(sky[2]).toBeGreaterThan(sky[0]);
    const water = px(frames.view, 120, 130);
    expect(water[1]).toBeGreaterThan(WATER[1]);
    near(px(frames.view, 120, 90), px(frames.without, 120, 90), 1e-4);
  });

  it("draws a 4096 px frame", () => {
    const big = render({ big: { bag: on, w: 4096, h: 2731, textures: { [MASK]: maskTexture(maskOf(1024, 683), 1), [SKY]: skyImage() } } });
    near(px(big.big, 2048, 200), px(frames.replaced, 120, 20), 3e-3);
  });
});

/** The frame reads the photo SHIFT px to its left: its first columns lie past the edge. */
const SHIFT = 40;
const shiftStage: ProcessingStageContribution = {
  id: "test.shift",
  name: "Shift",
  phase: "geometry",
  uniforms: [],
  glsl: `srcUv.x -= ${(SHIFT / W).toFixed(8)};`,
};
/** Fills them with a copy from COPY px further right, or, for `nowhere`, says
 *  every pixel lies far outside, as a measuring frame does. */
const COPY = 120;
const fillStage = (nowhere = false): ProcessingStageContribution => ({
  id: "test.fill",
  name: "Fill",
  phase: "geometry",
  fillsFrame: true,
  uniforms: [],
  glsl: nowhere
    ? "slFilled = true; srcUv = vUv; slPlaceUv = vec2(-1000.0);"
    : `slFilled = true; if (srcUv.x < 0.0) srcUv.x += ${(COPY / W).toFixed(8)};`,
});

describe.skipIf(!PLACES)("past the photo's edge, where another extension fills the frame", () => {
  const sky = { [MASK]: maskTexture(maskOf(W, H), 1), [SKY]: skyImage(true) };
  const filled = [shiftStage, fillStage()];
  const wide = bag({ scale: 200, reflection: 0 });
  const frames = render({
    wide: { bag: wide, textures: sky, geometry: filled },
    tight: { bag: bag({ reflection: 0 }), textures: sky, geometry: filled },
    measured: { bag: wide, textures: sky, geometry: [fillStage(true)] },
    without: { bag: {}, withStage: false, geometry: [fillStage(true)] },
    straightened: { bag: bag({ scale: 130 }), textures: sky, straighten: 8 },
    released: { bag: bag({ scale: 130 }), textures: sky, straighten: 8, places: false },
  });
  const red = (f: Frame, x: number) => px(f, x, 20)[0];

  it("goes on with the new sky where it lies", () => {
    // The sky's red climbs to the right all the way through the edge, which a
    // copy of the sky from 120 px on would break.
    for (let x = 4; x < 100; x += 6) expect(red(frames.wide, x + 6)).toBeGreaterThan(red(frames.wide, x));
    expect(red(frames.wide, SHIFT) - red(frames.wide, SHIFT - 6)).toBeLessThan(0.05);
  });

  it("mirrors a sky image that ends at the photo's edge", () => {
    for (const d of [3, 12, 30]) expect(Math.abs(red(frames.tight, SHIFT + d) - red(frames.tight, SHIFT - 1 - d))).toBeLessThan(0.01);
    expect(red(frames.tight, SHIFT + 60)).toBeGreaterThan(red(frames.tight, SHIFT + 3) + 0.02);
  });

  it("leaves the photo alone while the filling extension measures its light", () => {
    expect(worstDiff(frames.measured, frames.without)).toBeLessThan(2e-6);
  });

  it("draws every other frame as the stage without places does, bit for bit", () => {
    expect(worstDiff(frames.straightened, frames.released)).toBe(0);
  });
});
