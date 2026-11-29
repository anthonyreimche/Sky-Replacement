// Sky Replacement, a Safelight extension (GPL-3.0-or-later).
// The two colours the relight compares: the photo's own sky, as edited up to
// the masks (a "mask" capture, the colour the stage receives), and the new
// sky where it shows. Each is the mean scene-linear colour, weighted by the
// mask's sky share, over the mask's texels.

import type { Rgba } from "./library/library";
import { srgbToLinear } from "./look";
import { skyRect, skyUv, type PlaceInput } from "./placement";
import type { SkyMask } from "./seg/mask";

type V3 = [number, number, number];

/** A float frame as captureFloatFrame gives it: RGBA rows from the top. */
export interface FloatPixels {
  data: Float32Array;
  width: number;
  height: number;
}

/** The texels a mean visits: about this many on the long edge. */
const STEP_EDGE = 256;

function eachSkyTexel(mask: SkyMask, visit: (u: number, v: number, w: number) => void): void {
  const step = Math.max(1, Math.round(Math.max(mask.width, mask.height) / STEP_EDGE));
  for (let y = 0; y < mask.height; y += step) {
    for (let x = 0; x < mask.width; x += step) {
      const w = mask.sky[y * mask.width + x];
      if (w >= 0.5) visit((x + 0.5) / mask.width, (y + 0.5) / mask.height, w);
    }
  }
}

function weighted(mask: SkyMask, colourAt: (u: number, v: number) => V3): V3 | null {
  const sum: V3 = [0, 0, 0];
  let total = 0;
  eachSkyTexel(mask, (u, v, w) => {
    const c = colourAt(u, v);
    for (let i = 0; i < 3; i++) sum[i] += w * c[i];
    total += w;
  });
  return total > 0 ? [sum[0] / total, sum[1] / total, sum[2] / total] : null;
}

export function oldSkyMean(frame: FloatPixels, mask: SkyMask): V3 | null {
  return weighted(mask, (u, v) => {
    const x = Math.min(frame.width - 1, Math.floor(u * frame.width));
    const y = Math.min(frame.height - 1, Math.floor(v * frame.height));
    const o = 4 * (y * frame.width + x);
    return [frame.data[o], frame.data[o + 1], frame.data[o + 2]];
  });
}

export function newSkyMean(sky: Rgba, mask: SkyMask, place: PlaceInput & { flip: boolean }): V3 | null {
  const rect = skyRect(place);
  return weighted(mask, (u, v) => {
    const [su, sv] = skyUv(u, v, rect, place.aspect, place.flip);
    const x = Math.min(sky.width - 1, Math.floor(su * sky.width));
    const y = Math.min(sky.height - 1, Math.floor(sv * sky.height));
    const o = 4 * (y * sky.width + x);
    return [srgbToLinear(sky.data[o] / 255), srgbToLinear(sky.data[o + 1] / 255), srgbToLinear(sky.data[o + 2] / 255)];
  });
}
