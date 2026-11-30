import { describe, expect, it } from "vitest";
import {
  MASK_PRESENT_ALPHA,
  SKY_CLASS,
  WATER_CLASSES,
  decodeMask,
  encodeMask,
  guidedFilter,
  guidedFilterRgb,
  maskSize,
  maskTexture,
  probabilities,
  type SkyMask,
} from "../src/seg/mask";

const mask = (width: number, height: number, sky: number[], water: number[]): SkyMask => ({
  width,
  height,
  sky: Float32Array.from(sky),
  water: Float32Array.from(water),
});

describe("maskSize", () => {
  it("keeps the photo's aspect with its long edge at most 1024", () => {
    expect(maskSize(6000, 4000)).toEqual({ width: 1024, height: 683 });
    expect(maskSize(3000, 6000)).toEqual({ width: 512, height: 1024 });
    expect(maskSize(800, 600)).toEqual({ width: 800, height: 600 });
  });
});

describe("probabilities", () => {
  it("is the softmax share of sky, and of every water class together", () => {
    const classes = 150;
    const plane = 2;
    const logits = new Float32Array(classes * plane);
    // Pixel 0: sky dominant. Pixel 1: sea and lake share it.
    logits[SKY_CLASS * plane + 0] = 10;
    logits[26 * plane + 1] = 10;
    logits[128 * plane + 1] = 10;
    const p = probabilities(logits, classes, plane);
    const rest = 149 / (Math.exp(10) + 149);
    expect(p.sky[0]).toBeCloseTo(1 - rest, 5);
    expect(p.water[0]).toBeCloseTo(WATER_CLASSES.length / (Math.exp(10) + 149), 5);
    expect(p.water[1]).toBeCloseTo((2 * Math.exp(10) + WATER_CLASSES.length - 2) / (2 * Math.exp(10) + 148), 5);
    expect(p.sky[1]).toBeLessThan(1e-3);
  });

  it("names ADE20K's sky and its water, sea, river, lake and pool", () => {
    expect(SKY_CLASS).toBe(2);
    expect([...WATER_CLASSES].sort((a, b) => a - b)).toEqual([21, 26, 60, 109, 128]);
  });
});

describe("guidedFilter", () => {
  it("leaves a flat input flat", () => {
    const w = 16;
    const guide = new Float32Array(w * w).fill(0.5);
    const p = new Float32Array(w * w).fill(0.3);
    const q = guidedFilter(guide, p, w, w, 3, 1e-3);
    for (const v of q) expect(v).toBeCloseTo(0.3, 5);
  });

  it("pulls a blurry mask edge onto the guide's sharp edge", () => {
    const w = 32;
    const h = 8;
    const guide = new Float32Array(w * h);
    const p = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        guide[y * w + x] = x < 16 ? 0.9 : 0.1;
        // A ramp from x 10 to 22, as an upscaled model output has.
        p[y * w + x] = Math.min(1, Math.max(0, (22 - x) / 12));
      }
    }
    const q = guidedFilter(guide, p, w, h, 4, 1e-4);
    const row = 4 * w;
    // The input steps 1/12 a texel; the output steps at the guide's edge.
    expect(q[row + 15] - q[row + 16]).toBeGreaterThan(0.4);
    expect(q[row + 13]).toBeGreaterThan(p[row + 13]);
    expect(q[row + 18]).toBeLessThan(p[row + 18]);
  });
});

describe("guidedFilterRgb", () => {
  // Gold stone against a pale blue sky, at the same luma: a grey guide can't
  // tell them apart, the colour guide can.
  const w = 32;
  const h = 8;
  const gold = [0.78, 0.6, 0.3];
  const blue = [0.55, 0.64, 0.8];
  const lumaOf = (c: number[]) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

  function scene() {
    const planes = [new Float32Array(w * h), new Float32Array(w * h), new Float32Array(w * h)];
    const grey = new Float32Array(w * h);
    const p = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const c = x < 16 ? blue : gold;
        for (let k = 0; k < 3; k++) planes[k][y * w + x] = c[k];
        grey[y * w + x] = lumaOf(c);
        p[y * w + x] = Math.min(1, Math.max(0, (22 - x) / 12));
      }
    }
    return { planes, grey, p };
  }

  it("is set at equal luma", () => {
    expect(Math.abs(lumaOf(gold) - lumaOf(blue))).toBeLessThan(0.02);
  });

  it("snaps the mask onto a colour edge that the grey guide misses", () => {
    const { planes, grey, p } = scene();
    const row = 4 * w;
    const byColour = guidedFilterRgb(planes, p, w, h, 4, 1e-4);
    const byGrey = guidedFilter(grey, p, w, h, 4, 1e-4);
    expect(byColour[row + 15] - byColour[row + 16]).toBeGreaterThan(0.4);
    expect(byGrey[row + 15] - byGrey[row + 16]).toBeLessThan(0.2);
  });

  it("leaves a flat input flat", () => {
    const planes = [0.2, 0.5, 0.7].map((v) => new Float32Array(64).fill(v));
    const q = guidedFilterRgb(planes, new Float32Array(64).fill(0.3), 8, 8, 2, 1e-3);
    for (const v of q) expect(v).toBeCloseTo(0.3, 5);
  });
});

describe("encodeMask / decodeMask", () => {
  const m = mask(3, 2, [0, 0.5, 1, 1, 0.25, 0], [1, 0, 0, 0.5, 0, 0.75]);

  it("round-trips to 8 bits", () => {
    const back = decodeMask(encodeMask(m, "photo|a.jpg|1000|0"), "photo|a.jpg|1000|0");
    expect(back?.width).toBe(3);
    expect(back?.height).toBe(2);
    back?.sky.forEach((v, i) => expect(v).toBeCloseTo(m.sky[i], 2));
    back?.water.forEach((v, i) => expect(v).toBeCloseTo(m.water[i], 2));
  });

  it("reads a mask 1.0.0 kept (SKM1, found without tiles) as none, so it is found again", () => {
    const old = encodeMask(m, "a");
    old.set([0x53, 0x4b, 0x4d, 0x31], 0);
    expect(decodeMask(old, "a")).toBeNull();
    expect(Array.from(encodeMask(m, "a").slice(0, 4))).toEqual([0x53, 0x4b, 0x4d, 0x32]);
  });

  it("reads a mask made from another source, or bytes that aren't one, as none", () => {
    expect(decodeMask(encodeMask(m, "a"), "b")).toBeNull();
    expect(decodeMask(new Uint8Array([1, 2, 3]), "a")).toBeNull();
    expect(decodeMask(null, "a")).toBeNull();
    const cut = encodeMask(m, "a").slice(0, -1);
    expect(decodeMask(cut, "a")).toBeNull();
  });
});

describe("maskTexture", () => {
  it("packs sky in red and water in green, with the present mark in alpha", () => {
    const tex = maskTexture(mask(2, 1, [1, 0], [0, 0.5]), 7);
    expect(tex.format).toBe("rgba8");
    expect(tex.width).toBe(2);
    expect(tex.height).toBe(1);
    expect(tex.version).toBe(7);
    expect(Array.from(tex.data)).toEqual([255, 0, 0, MASK_PRESENT_ALPHA, 0, 128, 0, MASK_PRESENT_ALPHA]);
  });
});
