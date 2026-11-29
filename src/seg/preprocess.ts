// Sky Replacement, a Safelight extension (GPL-3.0-or-later).
// What the sky model takes and what is made of its answer. The model is
// PP-MobileSeg-Base: an RGB image of 512 × 512, the photo stretched to it,
// normalized by ImageNet's mean and spread, in; 150 ADE20K class logits per
// pixel at the same size, out.

import { maskSize, probabilities, refineMask, resample, type SkyMask } from "./mask";

export const MODEL_SIZE = 512;
const MEAN = [0.485, 0.456, 0.406];
const STD = [0.229, 0.224, 0.225];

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

/** 8-bit RGBA brought to `w` × `h` (each channel resampled), for the guide. */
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

/** The model's logits (`classes` planes of MODEL_SIZE²) as the mask of a
 *  `width` × `height` photo, whose pixels guide the mask's edges. */
export function maskFromLogits(logits: ArrayLike<number>, classes: number, rgba: ArrayLike<number>, width: number, height: number): SkyMask {
  const raw = probabilities(logits, classes, MODEL_SIZE * MODEL_SIZE);
  const size = maskSize(width, height);
  const data = resizeRgba(rgba, width, height, size.width, size.height);
  return refineMask(raw, MODEL_SIZE, MODEL_SIZE, { data, ...size });
}
