// Sky Replacement, a Safelight extension (GPL-3.0-or-later).
// What the sky model takes and what is made of its answers. The model is
// PP-MobileSeg-Base: an RGB image of exactly 512 × 512, normalized by
// ImageNet's mean and spread, in; 150 ADE20K class logits per pixel, out.
//
// A pass over the whole photo, stretched to the square, gives the scene; but
// at 512 px a lighthouse or a mast shrinks to a pixel or two and comes back
// half sky. So the photo is also read in overlapping 512 px tiles at the
// mask's size, which see such things whole, and the tiles' answers are
// blended. A tile alone lacks the photo's context (one of open water may look
// like sky), so it may not call sky or water further than a little past where
// the whole-photo pass does. The edges are then pulled onto the photo's own
// by a guided filter with its colour as the guide.

import { dilate, maskSize, probabilities, refineMask, resample, type SkyMask } from "./mask";

export const MODEL_SIZE = 512;
const MEAN = [0.485, 0.456, 0.406];
const STD = [0.229, 0.224, 0.225];

/** One run of the model: its input tensor (3 planes of MODEL_SIZE²) in, its
 *  logits (`classes` planes of MODEL_SIZE²) out. */
export type ModelRun = (input: Float32Array) => Promise<{ logits: ArrayLike<number>; classes: number }>;

/** 8-bit RGBA stretched to the model's square and laid out as its input
 *  tensor: three planes, normalized. */
export function modelInput(rgba: ArrayLike<number>, width: number, height: number): Float32Array {
  const plane = MODEL_SIZE * MODEL_SIZE;
  const data = new Float32Array(3 * plane);
  const channel = new Float32Array(width * height);
  for (let c = 0; c < 3; c++) {
    for (let i = 0; i < width * height; i++) channel[i] = rgba[4 * i + c] / 255;
    const resized = resample(channel, width, height, MODEL_SIZE, MODEL_SIZE);
    for (let i = 0; i < plane; i++) data[c * plane + i] = (resized[i] - MEAN[c]) / STD[c];
  }
  return data;
}

/** 8-bit RGBA brought to `w` × `h` (each channel resampled). */
export function resizeRgba(rgba: ArrayLike<number>, width: number, height: number, w: number, h: number): Uint8ClampedArray {
  if (w === width && h === height) return Uint8ClampedArray.from(rgba);
  const out = new Uint8ClampedArray(4 * w * h);
  const channel = new Float32Array(width * height);
  for (let c = 0; c < 4; c++) {
    for (let i = 0; i < width * height; i++) channel[i] = rgba[4 * i + c];
    const r = resample(channel, width, height, w, h);
    for (let i = 0; i < w * h; i++) out[4 * i + c] = r[i];
  }
  return out;
}

/** Where tiles start along a side `length` long: one tile when it fits,
 *  else evenly from one end to the other, overlapping by half or more. */
export function tilePositions(length: number): number[] {
  if (length <= MODEL_SIZE) return [0];
  const n = Math.ceil((length - MODEL_SIZE) / (MODEL_SIZE / 2)) + 1;
  return Array.from({ length: n }, (_, i) => Math.round((i * (length - MODEL_SIZE)) / (n - 1)));
}

/** The model's input for the tile at (x0, y0) of an image `w` × `h`; past
 *  the image's edge its last row or column repeats. */
function tileInput(rgba: ArrayLike<number>, w: number, h: number, x0: number, y0: number): Float32Array {
  const plane = MODEL_SIZE * MODEL_SIZE;
  const data = new Float32Array(3 * plane);
  for (let y = 0; y < MODEL_SIZE; y++) {
    const sy = Math.min(h - 1, y0 + y);
    for (let x = 0; x < MODEL_SIZE; x++) {
      const o = 4 * (sy * w + Math.min(w - 1, x0 + x));
      for (let c = 0; c < 3; c++) data[c * plane + y * MODEL_SIZE + x] = (rgba[o + c] / 255 - MEAN[c]) / STD[c];
    }
  }
  return data;
}

/** A tile's weight at `d` texels from its nearest edge: low at the edge,
 *  where the model sees least around a pixel, full a little way in. */
const tileWeight = (d: number) => Math.max(0.05, Math.min(1, (d + 1) / 64));

/** How far past the whole-photo pass a tile may call sky or water, as a
 *  share of the model's square. */
export const TILE_REACH = 0.024;

/** Finds the sky and water of a `width` × `height` photo (8-bit RGBA). */
export async function detectMask(run: ModelRun, rgba: ArrayLike<number>, width: number, height: number): Promise<SkyMask> {
  const size = maskSize(width, height);
  const W = size.width;
  const H = size.height;
  const px = resizeRgba(rgba, width, height, W, H);
  const plane = MODEL_SIZE * MODEL_SIZE;

  const whole = await run(modelInput(px, W, H));
  const g = probabilities(whole.logits, whole.classes, plane);
  const wholeSky = resample(g.sky, MODEL_SIZE, MODEL_SIZE, W, H);
  const wholeWater = resample(g.water, MODEL_SIZE, MODEL_SIZE, W, H);
  if (W <= MODEL_SIZE && H <= MODEL_SIZE) return refineMask({ sky: wholeSky, water: wholeWater }, { data: px, width: W, height: H });

  const sky = new Float32Array(W * H);
  const water = new Float32Array(W * H);
  const weights = new Float32Array(W * H);
  for (const y0 of tilePositions(H)) {
    for (const x0 of tilePositions(W)) {
      const out = await run(tileInput(px, W, H, x0, y0));
      const t = probabilities(out.logits, out.classes, plane);
      for (let y = 0; y < MODEL_SIZE && y0 + y < H; y++) {
        const wy = tileWeight(Math.min(y, MODEL_SIZE - 1 - y));
        for (let x = 0; x < MODEL_SIZE && x0 + x < W; x++) {
          const wt = wy * tileWeight(Math.min(x, MODEL_SIZE - 1 - x));
          const i = (y0 + y) * W + x0 + x;
          sky[i] += wt * t.sky[y * MODEL_SIZE + x];
          water[i] += wt * t.water[y * MODEL_SIZE + x];
          weights[i] += wt;
        }
      }
    }
  }
  // Widened at the model's own size, before it is brought to the mask's.
  const reach = Math.max(1, Math.round(TILE_REACH * MODEL_SIZE));
  const capSky = resample(dilate(g.sky, MODEL_SIZE, MODEL_SIZE, reach), MODEL_SIZE, MODEL_SIZE, W, H);
  const capWater = resample(dilate(g.water, MODEL_SIZE, MODEL_SIZE, reach), MODEL_SIZE, MODEL_SIZE, W, H);
  for (let i = 0; i < W * H; i++) {
    sky[i] = Math.min(sky[i] / weights[i], capSky[i]);
    water[i] = Math.min(water[i] / weights[i], capWater[i]);
  }
  return refineMask({ sky, water }, { data: px, width: W, height: H });
}
