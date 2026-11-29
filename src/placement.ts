// Sky Replacement, a Safelight extension (GPL-3.0-or-later).
// Where the new sky goes. Lengths are in frame heights (the frame is `aspect`
// wide and 1 high) and v runs down from the top, as source UV does.
//
// The horizon is the bottom of the photo's sky: the sky image sits with its
// bottom edge there, as wide as the frame, or taller and wider when it would
// otherwise stop short of the frame's top. Scale grows it about the horizon;
// Horizontal and Vertical move it within what overhangs the frame, so it
// always covers the sky. The waterline is the top of the water below the
// horizon, the line reflections mirror about.

import type { SkyMask } from "./seg/mask";

const percentile = (values: number[], q: number): number => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(q * (sorted.length - 1))];
};

/** The bottom of the photo's sky (source v), or null when it has none. The
 *  lowest sky of each column counts; a stray speck in a column or two below
 *  the rest is left out. */
export function horizonOf(mask: SkyMask): number | null {
  const { width, height, sky } = mask;
  const lows: number[] = [];
  for (let x = 0; x < width; x++) {
    for (let y = height - 1; y >= 0; y--) {
      if (sky[y * width + x] >= 0.5) {
        lows.push((y + 1) / height);
        break;
      }
    }
  }
  return lows.length === 0 ? null : percentile(lows, 0.99);
}

/** The share of columns that must hold water for it to set the waterline. */
const WATER_COLUMNS = 0.02;

/** The top of the water below `horizon` (source v): the median of each
 *  column's highest water, or the horizon when the photo holds next to no
 *  water. */
export function waterlineOf(mask: SkyMask, horizon: number): number {
  const { width, height, water } = mask;
  const from = Math.min(height - 1, Math.max(0, Math.round(horizon * height)));
  const tops: number[] = [];
  for (let x = 0; x < width; x++) {
    for (let y = from; y < height; y++) {
      if (water[y * width + x] >= 0.5) {
        tops.push(y / height);
        break;
      }
    }
  }
  if (tops.length < Math.max(1, WATER_COLUMNS * width)) return horizon;
  return Math.max(horizon, percentile(tops, 0.5));
}

export interface PlaceInput {
  /** The frame's width over its height. */
  aspect: number;
  horizon: number;
  /** The sky image's width over its height. */
  skyAspect: number;
  /** 100 to 300, percent. */
  scale: number;
  /** −100 to 100: share of the overhang, left to right. */
  posX: number;
  /** 0 to 100: share of the overhang above the frame, moved down. */
  posY: number;
}

export interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export function skyRect(p: PlaceInput): Rect {
  const base = Math.max(p.aspect / p.skyAspect, p.horizon, 1e-3);
  const height = (base * p.scale) / 100;
  const width = height * p.skyAspect;
  const cx = p.aspect / 2 + ((p.posX / 100) * Math.max(width - p.aspect, 0)) / 2;
  const bottom = p.horizon + (p.posY / 100) * Math.max(height - p.horizon, 0);
  return { left: cx - width / 2, top: bottom - height, width, height };
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** The sky image's UV (0 to 1, v down) at source UV (u, v). */
export function skyUv(u: number, v: number, rect: Rect, aspect: number, flip: boolean): [number, number] {
  const su = clamp01((u * aspect - rect.left) / rect.width);
  return [flip ? 1 - su : su, clamp01((v - rect.top) / rect.height)];
}
