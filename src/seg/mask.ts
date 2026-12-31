// Sky Replacement, a Safelight extension (GPL-3.0-or-later).
// A photo's sky and water masks: 0 to 1 per texel, rows from the top of the
// decoded source, as the source lies in the stage's passes. Here they are
// read from the model's answer, refined against the photo, kept with the
// photo and packed for the GPU.

import type { StageTextureData } from "../safelight";

export interface SkyMask {
  width: number;
  height: number;
  sky: Float32Array;
  water: Float32Array;
}

/** The longest edge a mask is kept at. */
export const MAX_MASK_EDGE = 1024;

/** ADE20K's sky class, as the model numbers its outputs (0-based). */
export const SKY_CLASS = 2;
/** ADE20K's water, sea, river, swimming pool and lake. */
export const WATER_CLASSES: readonly number[] = [21, 26, 60, 109, 128];

export function maskSize(width: number, height: number): { width: number; height: number } {
  const scale = Math.min(1, MAX_MASK_EDGE / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** The share of sky, and of all the water classes together, in each pixel of
 *  the model's answer: `classes` planes of `plane` logits each. */
export function probabilities(logits: ArrayLike<number>, classes: number, plane: number): { sky: Float32Array; water: Float32Array } {
  const sky = new Float32Array(plane);
  const water = new Float32Array(plane);
  // The logits lie class by class, so each loop runs along a class's plane,
  // in memory order. A class more than SKIP below the pixel's leader adds
  // under 2e-9 to the sum: its exp is left out.
  const SKIP = 20;
  const max = new Float32Array(plane).fill(-Infinity);
  for (let c = 0; c < classes; c++) {
    const o = c * plane;
    for (let i = 0; i < plane; i++) if (logits[o + i] > max[i]) max[i] = logits[o + i];
  }
  const sum = new Float32Array(plane);
  const add = (into: Float32Array, c: number) => {
    const o = c * plane;
    for (let i = 0; i < plane; i++) {
      const d = logits[o + i] - max[i];
      if (d > -SKIP) into[i] += Math.exp(d);
    }
  };
  for (let c = 0; c < classes; c++) add(sum, c);
  add(sky, SKY_CLASS);
  for (const c of WATER_CLASSES) add(water, c);
  for (let i = 0; i < plane; i++) {
    sky[i] /= sum[i];
    water[i] = Math.min(1, water[i] / sum[i]);
  }
  return { sky, water };
}

/** `data` (`width` × `height`) resampled to `w` × `h`, bilinear, texel centres aligned. */
export function resample(data: Float32Array, width: number, height: number, w: number, h: number): Float32Array {
  const out = new Float32Array(w * h);
  const sx = width / w;
  const sy = height / h;
  for (let y = 0; y < h; y++) {
    const fy = Math.min(height - 1, Math.max(0, (y + 0.5) * sy - 0.5));
    const y0 = Math.floor(fy);
    const y1 = Math.min(height - 1, y0 + 1);
    const ty = fy - y0;
    for (let x = 0; x < w; x++) {
      const fx = Math.min(width - 1, Math.max(0, (x + 0.5) * sx - 0.5));
      const x0 = Math.floor(fx);
      const x1 = Math.min(width - 1, x0 + 1);
      const tx = fx - x0;
      const a = data[y0 * width + x0] * (1 - tx) + data[y0 * width + x1] * tx;
      const b = data[y1 * width + x0] * (1 - tx) + data[y1 * width + x1] * tx;
      out[y * w + x] = a * (1 - ty) + b * ty;
    }
  }
  return out;
}

/** The mean of `data` over the (2r+1)² box around each texel, the box cut at
 *  the frame's edges. */
function boxMean(data: Float32Array, w: number, h: number, r: number): Float32Array {
  const sat = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      row += data[y * w + x];
      sat[(y + 1) * (w + 1) + x + 1] = sat[y * (w + 1) + x + 1] + row;
    }
  }
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r);
    const y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r);
      const x1 = Math.min(w, x + r + 1);
      const s = sat[y1 * (w + 1) + x1] - sat[y0 * (w + 1) + x1] - sat[y1 * (w + 1) + x0] + sat[y0 * (w + 1) + x0];
      out[y * w + x] = s / ((x1 - x0) * (y1 - y0));
    }
  }
  return out;
}

/** He, Sun and Tang's guided filter with a grey guide: `p` smoothed where the
 *  guide is flat and its edges moved onto the guide's. */
export function guidedFilter(guide: Float32Array, p: Float32Array, w: number, h: number, r: number, eps: number): Float32Array {
  const n = w * h;
  const ip = new Float32Array(n);
  const ii = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    ip[i] = guide[i] * p[i];
    ii[i] = guide[i] * guide[i];
  }
  const meanI = boxMean(guide, w, h, r);
  const meanP = boxMean(p, w, h, r);
  const corrIp = boxMean(ip, w, h, r);
  const corrIi = boxMean(ii, w, h, r);
  const a = new Float32Array(n);
  const b = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const varI = corrIi[i] - meanI[i] * meanI[i];
    const covIp = corrIp[i] - meanI[i] * meanP[i];
    a[i] = covIp / (varI + eps);
    b[i] = meanP[i] - a[i] * meanI[i];
  }
  const meanA = boxMean(a, w, h, r);
  const meanB = boxMean(b, w, h, r);
  const q = new Float32Array(n);
  for (let i = 0; i < n; i++) q[i] = meanA[i] * guide[i] + meanB[i];
  return q;
}

/** The guided filter with a colour guide (three planes): an edge between two
 *  colours of the same brightness, gold stone against a pale sky, is found
 *  as well as one between light and dark. */
export function guidedFilterRgb(guide: readonly Float32Array[], p: Float32Array, w: number, h: number, r: number, eps: number): Float32Array {
  const n = w * h;
  const [I0, I1, I2] = guide;
  const product = (a: Float32Array, b: Float32Array) => {
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) out[i] = a[i] * b[i];
    return out;
  };
  const mean = (d: Float32Array) => boxMean(d, w, h, r);
  const m = [mean(I0), mean(I1), mean(I2)];
  const mp = mean(p);
  const cov = [mean(product(I0, p)), mean(product(I1, p)), mean(product(I2, p))];
  const v00 = mean(product(I0, I0));
  const v01 = mean(product(I0, I1));
  const v02 = mean(product(I0, I2));
  const v11 = mean(product(I1, I1));
  const v12 = mean(product(I1, I2));
  const v22 = mean(product(I2, I2));
  const a = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
  const b = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const c0 = cov[0][i] - m[0][i] * mp[i];
    const c1 = cov[1][i] - m[1][i] * mp[i];
    const c2 = cov[2][i] - m[2][i] * mp[i];
    // The guide's covariance in the window, regularised, inverted by its adjugate.
    const s00 = v00[i] - m[0][i] * m[0][i] + eps;
    const s01 = v01[i] - m[0][i] * m[1][i];
    const s02 = v02[i] - m[0][i] * m[2][i];
    const s11 = v11[i] - m[1][i] * m[1][i] + eps;
    const s12 = v12[i] - m[1][i] * m[2][i];
    const s22 = v22[i] - m[2][i] * m[2][i] + eps;
    const i00 = s11 * s22 - s12 * s12;
    const i01 = s02 * s12 - s01 * s22;
    const i02 = s01 * s12 - s02 * s11;
    const i11 = s00 * s22 - s02 * s02;
    const i12 = s01 * s02 - s00 * s12;
    const i22 = s00 * s11 - s01 * s01;
    const det = s00 * i00 + s01 * i01 + s02 * i02;
    const a0 = (i00 * c0 + i01 * c1 + i02 * c2) / det;
    const a1 = (i01 * c0 + i11 * c1 + i12 * c2) / det;
    const a2 = (i02 * c0 + i12 * c1 + i22 * c2) / det;
    a[0][i] = a0;
    a[1][i] = a1;
    a[2][i] = a2;
    b[i] = mp[i] - a0 * m[0][i] - a1 * m[1][i] - a2 * m[2][i];
  }
  const ma = a.map(mean);
  const mb = mean(b);
  const q = new Float32Array(n);
  for (let i = 0; i < n; i++) q[i] = ma[0][i] * I0[i] + ma[1][i] * I1[i] + ma[2][i] * I2[i] + mb[i];
  return q;
}

/** 8-bit RGBA rows as three planes, 0 to 1, for a colour guide. */
export function rgbPlanes(rgba: ArrayLike<number>, n: number): Float32Array[] {
  const planes = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) planes[c][i] = rgba[4 * i + c] / 255;
  return planes;
}

/** The largest value within `r` texels (a square), each texel. */
export function dilate(data: Float32Array, w: number, h: number, r: number): Float32Array {
  const rows = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let m = 0;
      for (let k = Math.max(0, x - r); k <= Math.min(w - 1, x + r); k++) m = Math.max(m, data[y * w + k]);
      rows[y * w + x] = m;
    }
  }
  const out = new Float32Array(w * h);
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) {
      let m = 0;
      for (let k = Math.max(0, y - r); k <= Math.min(h - 1, y + r); k++) m = Math.max(m, rows[k * w + x]);
      out[y * w + x] = m;
    }
  }
  return out;
}

/** The guided filter's radius, in mask texels, and its regularisation. */
export const GUIDE_RADIUS = 6;
export const GUIDE_EPS = 4e-4;

/** Sky and water shares at the mask's size, their edges pulled onto the
 *  photo's (`pixels`, 8-bit RGBA, the same size) by its colour. */
export function refineMask(raw: { sky: Float32Array; water: Float32Array }, pixels: { data: ArrayLike<number>; width: number; height: number }): SkyMask {
  const { width, height } = pixels;
  const guide = rgbPlanes(pixels.data, width * height);
  const fit = (d: Float32Array) => guidedFilterRgb(guide, d, width, height, GUIDE_RADIUS, GUIDE_EPS).map((v) => Math.min(1, Math.max(0, v)));
  return { width, height, sky: fit(raw.sky), water: fit(raw.water) };
}

// Kept with the photo (api.develop.putPhotoData), so reopening or exporting
// it needs no second detection. Layout, little-endian: "SKM2", width and
// height (u16 each), a hash of the source it was made from (u32: a rotated or
// replaced file reads as no mask), the mark of the photo's strokes where that
// is another (u32, else 0), then the sky and the water as u8 planes, rows from
// the top. 1.0.0 kept "SKM1", found without tiles: it reads as no mask, so the
// photo's sky is found again, better.

export const MASK_DATA_KEY = "sky-mask";
const MAGIC = 0x324d4b53;
const HEADER = 16;

/** A short hash of `text` (FNV-1a), for naming what it describes. */
export function hash32(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

const byte = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 255);

export function encodeMask(mask: SkyMask, sourceKey: string, strokeMark = hash32(sourceKey)): Uint8Array {
  const n = mask.width * mask.height;
  const bytes = new Uint8Array(HEADER + 2 * n);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, MAGIC, true);
  view.setUint16(4, mask.width, true);
  view.setUint16(6, mask.height, true);
  view.setUint32(8, hash32(sourceKey), true);
  view.setUint32(12, strokeMark === hash32(sourceKey) ? 0 : strokeMark, true);
  for (let i = 0; i < n; i++) {
    bytes[HEADER + i] = byte(mask.sky[i]);
    bytes[HEADER + n + i] = byte(mask.water[i]);
  }
  return bytes;
}

/** What the mask kept in `bytes` was made from, and the mark of its photo's
 *  strokes where that is another (else 0); null when it isn't one. */
export function keptHashes(bytes: Uint8Array | null): { source: number; strokes: number } | null {
  if (!bytes || bytes.byteLength < HEADER) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return view.getUint32(0, true) === MAGIC ? { source: view.getUint32(8, true), strokes: view.getUint32(12, true) } : null;
}

/** The mask kept in `bytes`, or null when it isn't one, or was made from
 *  another source than `sourceKey`. */
export function decodeMask(bytes: Uint8Array | null, sourceKey: string): SkyMask | null {
  if (!bytes || bytes.byteLength < HEADER) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0, true) !== MAGIC || view.getUint32(8, true) !== hash32(sourceKey)) return null;
  const width = view.getUint16(4, true);
  const height = view.getUint16(6, true);
  const n = width * height;
  if (n === 0 || bytes.byteLength !== HEADER + 2 * n) return null;
  const sky = new Float32Array(n);
  const water = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    sky[i] = bytes[HEADER + i] / 255;
    water[i] = bytes[HEADER + n + i] / 255;
  }
  return { width, height, sky, water };
}

/** Alpha of every mask texel: the opaque black core draws for a variant it
 *  holds no data for reads as no mask. */
export const MASK_PRESENT_ALPHA = 128;

export function maskTexture(mask: SkyMask, version: number): StageTextureData {
  const n = mask.width * mask.height;
  const data = new Uint8Array(4 * n);
  for (let i = 0; i < n; i++) {
    data[4 * i] = byte(mask.sky[i]);
    data[4 * i + 1] = byte(mask.water[i]);
    data[4 * i + 3] = MASK_PRESENT_ALPHA;
  }
  return { data, width: mask.width, height: mask.height, format: "rgba8", version };
}
