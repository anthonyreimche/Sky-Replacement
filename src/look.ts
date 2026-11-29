// Sky Replacement, a Safelight extension (GPL-3.0-or-later).
// What the stage does to a pixel, in the stage's scene-linear Rec. 709, as
// plain functions: the shader (glsl.ts) does the same, and the GPU test holds
// the two together.
//
//   edge      the detected sky share, its edge moved by Edge and steepened
//             as Feather falls.
//   horizon   the new sky fades into the photo's own over a band above the
//             horizon (Horizon blend), so the haze there stays.
//   relight   everything is moved toward the new sky's light: by a share of
//             the stops between the old and the new sky's mean, and of their
//             colour (as a gain of luma 1); the new sky over it hides it
//             where it shows.
//   reflect   over water, the photo's own reflection of the old sky is
//             turned into one of the new: the pixel is multiplied by the new
//             sky over the old at the mirrored point, where that point is sky.

import type { Params } from "./params";

type V3 = readonly [number, number, number];
type Out3 = [number, number, number];

export const luma = (c: V3): number => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

export function srgbToLinear(v: number): number {
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

const smoothstep = (e0: number, e1: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

/** How far Edge moves the threshold, at ±100. */
export const EDGE_SPAN = 0.45;
/** The edge's half-width at Feather 0, and what Feather 100 adds. */
export const FEATHER_MIN = 0.02;
export const FEATHER_SPAN = 0.48;

export function edgeRemap(m: number, edge: number, feather: number): number {
  const t = 0.5 - (EDGE_SPAN * edge) / 100;
  const f = FEATHER_MIN + (FEATHER_SPAN * feather) / 100;
  return smoothstep(t - f, t + f, m);
}

/** The band Horizon blend 100 fades over: a share of the sky's height. */
export const HORIZON_BAND = 0.3;

export function horizonFade(v: number, horizon: number, blend: number): number {
  const band = (HORIZON_BAND * horizon * blend) / 100;
  return band <= 1e-6 ? 1 : 1 - smoothstep(horizon - band, horizon, v);
}

/** The relight moves the scene by up to this share of the sky's change… */
export const RELIGHT_SHARE = 0.5;
/** …of a change in brightness of at most this many stops. */
export const RELIGHT_MAX_STOPS = 4;
const TINY = 1e-6;

/** The gain the relight puts on the scene. */
export function relightGain(oldSky: V3, newSky: V3, p: Params): Out3 {
  const a = p.amount / 100;
  const lo = Math.max(luma(oldSky), TINY);
  const lnRaw = Math.max(luma(newSky), TINY);
  const ln = lnRaw * 2 ** p.exposure;
  const stops = Math.min(RELIGHT_MAX_STOPS, Math.max(-RELIGHT_MAX_STOPS, Math.log2(ln / lo)));
  const gB = 2 ** ((stops * RELIGHT_SHARE * p.relightBrightness * a) / 100);
  const k = (RELIGHT_SHARE * p.relightColour * a) / 100;
  const tint = [0, 1, 2].map((i) => (Math.max(newSky[i], TINY) / lnRaw / (Math.max(oldSky[i], TINY) / lo)) ** k) as Out3;
  const norm = Math.max(luma(tint), TINY);
  return [0, 1, 2].map((i) => (gB * tint[i]) / norm) as Out3;
}

/** The bounds of the reflection's ratio, so a black old sky can't blow it up. */
export const RATIO_MIN = 1 / 16;
export const RATIO_MAX = 16;

export interface ReflectionInput {
  /** The photo's own colour at the mirrored point. */
  oldSky: V3;
  /** The new sky's colour at the mirrored point (before Sky exposure). */
  newSky: V3;
  /** The (edge-remapped) sky share at the mirrored point. */
  skyAtMirror: number;
  /** The water share at the pixel. */
  water: number;
  params: Params;
}

export interface Reflection {
  gain: Out3;
  weight: number;
}

export function reflectionAt(r: ReflectionInput): Reflection {
  const ev = 2 ** r.params.exposure;
  const gain = [0, 1, 2].map((i) => Math.min(RATIO_MAX, Math.max(RATIO_MIN, (r.newSky[i] * ev) / Math.max(r.oldSky[i], 1e-4)))) as Out3;
  const weight = (r.params.reflection / 100) * (r.params.amount / 100) * r.skyAtMirror * r.water;
  return { gain, weight };
}

/** How far the ripple blur reaches at 100, in frame heights either way. */
export const RIPPLE_SPAN = 0.03;

export interface PixelInput {
  lin: V3;
  /** Source v of the pixel. */
  v: number;
  /** The new sky's linear colour here (before Sky exposure). */
  sky: V3;
  /** The detected sky share here, before Edge and Feather. */
  mask: number;
  horizon: number;
  relight: V3;
  reflection: Reflection | null;
  params: Params;
}

export function compositePixel(px: PixelInput): Out3 {
  const p = px.params;
  const m = edgeRemap(px.mask, p.edge, p.feather) * horizonFade(px.v, px.horizon, p.horizonBlend) * (p.amount / 100);
  const ev = 2 ** p.exposure;
  const w = px.reflection?.weight ?? 0;
  return [0, 1, 2].map((i) => {
    const g = px.relight[i] * (1 - w) + (px.reflection?.gain[i] ?? 1) * w;
    return px.lin[i] * g * (1 - m) + px.sky[i] * ev * m;
  }) as Out3;
}
