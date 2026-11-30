// @vitest-environment node
// Detection over tiles: the model takes only 512 × 512, so a thin structure
// shrinks to under a pixel in a pass over the whole photo. Tiles at the mask's
// resolution see it; the whole-photo pass, widened a little, caps what the
// tiles may call sky or water, since a tile alone lacks the photo's context.

import { describe, expect, it } from "vitest";
import { SKY_CLASS } from "../src/seg/mask";
import { detectMask, tilePositions, type ModelRun } from "../src/seg/preprocess";

const CLASSES = 150;
const T = 512;
const MEAN = [0.485, 0.456, 0.406];
const STD = [0.229, 0.224, 0.225];

/** A stand-in model: sky where its input is blue rather than red, by how much. */
function blueIsSky(opts: { skyWhenNoBlue?: boolean } = {}): ModelRun & { runs: number } {
  const run = async (input: Float32Array) => {
    run.runs++;
    const plane = T * T;
    // Every other class far behind, so a pixel half sky and half ground reads
    // as half sky, as a real model's blurred edge does.
    const logits = new Float32Array(CLASSES * plane).fill(-10);
    let blue = 0;
    for (let i = 0; i < plane; i++) {
      const r = input[i] * STD[0] + MEAN[0];
      const b = input[2 * plane + i] * STD[2] + MEAN[2];
      if (b > r) blue++;
      logits[SKY_CLASS * plane + i] = 20 * (b - r);
      logits[4 * plane + i] = 20 * (r - b);
    }
    // A model that, with no sky in view, calls everything sky.
    if (opts.skyWhenNoBlue && blue === 0) for (let i = 0; i < plane; i++) logits[SKY_CLASS * plane + i] = 30;
    return { logits, classes: CLASSES };
  };
  run.runs = 0;
  return run;
}

/** RGBA rows: blue above `horizon`, red below, and a one-pixel red column up
 *  through the sky at `column`. */
function photo(w: number, h: number, horizon: number, column: number): Uint8ClampedArray {
  const px = new Uint8ClampedArray(4 * w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const sky = y < horizon && x !== column;
      px.set(sky ? [40, 90, 230, 255] : [220, 60, 30, 255], 4 * (y * w + x));
    }
  }
  return px;
}

describe("tilePositions", () => {
  it("covers a side with 512 px tiles overlapping by half or more", () => {
    expect(tilePositions(1024)).toEqual([0, 256, 512]);
    expect(tilePositions(683)).toEqual([0, 171]);
    expect(tilePositions(512)).toEqual([0]);
    expect(tilePositions(300)).toEqual([0]);
  });
});

describe("detectMask", { timeout: 60_000 }, () => {
  it("keeps a one-pixel structure through the sky that the whole-photo pass loses", async () => {
    const model = blueIsSky();
    const mask = await detectMask(model, photo(1024, 512, 400, 600), 1024, 512);
    expect(mask.width).toBe(1024);
    expect(mask.height).toBe(512);
    expect(mask.sky[100 * 1024 + 600]).toBeLessThan(0.1);
    expect(mask.sky[100 * 1024 + 300]).toBeGreaterThan(0.9);
    expect(mask.sky[450 * 1024 + 300]).toBeLessThan(0.1);
    // The whole photo once, then three tiles across one row.
    expect(model.runs).toBe(4);
  });

  it("never lets a tile call sky where the whole photo says there is none", async () => {
    const mask = await detectMask(blueIsSky({ skyWhenNoBlue: true }), photo(1024, 1024, 300, -1), 1024, 1024);
    expect(mask.sky[900 * 1024 + 500]).toBeLessThan(0.1);
    expect(mask.sky[100 * 1024 + 500]).toBeGreaterThan(0.9);
  });

  it("brings a large photo down to the mask's size first", async () => {
    const mask = await detectMask(blueIsSky(), photo(2048, 1024, 800, -1), 2048, 1024);
    expect(mask.width).toBe(1024);
    expect(mask.height).toBe(512);
  });
});
