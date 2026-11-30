// Sky Replacement, a Safelight extension (GPL-3.0-or-later).
// Fixing the masks by hand: strokes that add or remove sky or water, kept in
// the photo's param bag (so they undo, copy and export with the edit) and
// laid over the detected masks before they go to the GPU.

import type { SkyMask } from "./mask";

/** One stroke: its dabs as flat [x, y, r, …] triples, x and y 0 to 1 across
 *  the decoded source and r a share of its height, as core's brush dabs are. */
export interface MaskStroke {
  target: "sky" | "water";
  /** 1 adds, −1 removes. */
  dir: 1 | -1;
  /** 0 to 1: how far one stroke moves the mask toward 1 or 0. */
  amount: number;
  /** 0 to 1: the share of the radius the edge fades over. */
  feather: number;
  dabs: number[];
  /** A hash of the source of the photo it was painted on (controller.ts):
   *  pasted onto another photo, it is left out there. */
  src?: number;
}

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** The strokes a bag value holds; anything malformed is left out. */
export function readStrokes(value: unknown): MaskStroke[] {
  if (!Array.isArray(value)) return [];
  const out: MaskStroke[] = [];
  for (const s of value) {
    if (typeof s !== "object" || s === null) continue;
    const { target, dir, amount, feather, dabs, src } = s as Partial<Record<keyof MaskStroke, unknown>>;
    if ((target !== "sky" && target !== "water") || (dir !== 1 && dir !== -1) || !isNum(amount) || !isNum(feather)) continue;
    if (!Array.isArray(dabs) || dabs.length === 0 || dabs.length % 3 !== 0 || !dabs.every(isNum)) continue;
    const stroke: MaskStroke = { target, dir, amount: clamp01(amount), feather: clamp01(feather), dabs };
    if (isNum(src)) stroke.src = src;
    out.push(stroke);
  }
  return out;
}

/** A stroke's coverage at a distance `t` radii from a dab's centre. */
function dabCoverage(t: number, feather: number): number {
  if (t >= 1) return 0;
  const inner = 1 - feather;
  if (t <= inner) return 1;
  const s = (t - inner) / (1 - inner);
  return 1 - s * s * (3 - 2 * s);
}

/** `mask` with `strokes` laid over it, in order. Within one stroke the dabs
 *  don't add up: the stroke moves each texel by its most covering dab. */
export function applyStrokes(mask: SkyMask, strokes: readonly MaskStroke[]): SkyMask {
  if (strokes.length === 0) return mask;
  const { width, height } = mask;
  const planes = { sky: Float32Array.from(mask.sky), water: Float32Array.from(mask.water) };
  const cover = new Float32Array(width * height);
  for (const stroke of strokes) {
    cover.fill(0);
    let x0 = width;
    let y0 = height;
    let x1 = -1;
    let y1 = -1;
    for (let k = 0; k + 2 < stroke.dabs.length; k += 3) {
      const cx = stroke.dabs[k] * width - 0.5;
      const cy = stroke.dabs[k + 1] * height - 0.5;
      const rad = Math.max(0.5, stroke.dabs[k + 2] * height);
      const ax = Math.max(0, Math.floor(cx - rad));
      const bx = Math.min(width - 1, Math.ceil(cx + rad));
      const ay = Math.max(0, Math.floor(cy - rad));
      const by = Math.min(height - 1, Math.ceil(cy + rad));
      x0 = Math.min(x0, ax);
      y0 = Math.min(y0, ay);
      x1 = Math.max(x1, bx);
      y1 = Math.max(y1, by);
      for (let y = ay; y <= by; y++) {
        for (let x = ax; x <= bx; x++) {
          const c = dabCoverage(Math.hypot(x - cx, y - cy) / rad, stroke.feather);
          const i = y * width + x;
          if (c > cover[i]) cover[i] = c;
        }
      }
    }
    const plane = planes[stroke.target];
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const i = y * width + x;
        const k = cover[i] * stroke.amount;
        if (k <= 0) continue;
        plane[i] = stroke.dir > 0 ? plane[i] + (1 - plane[i]) * k : plane[i] * (1 - k);
      }
    }
  }
  return { width, height, ...planes };
}

/** A dab rounded for the bag: enough for a texel of an 8K frame, and short. */
export const roundDab = (v: number): number => Math.round(v * 1e5) / 1e5;
