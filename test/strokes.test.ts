import { describe, expect, it } from "vitest";
import type { SkyMask } from "../src/seg/mask";
import { applyStrokes, readStrokes, type MaskStroke } from "../src/seg/strokes";

const flat = (w: number, h: number, sky: number, water: number): SkyMask => ({
  width: w,
  height: h,
  sky: new Float32Array(w * h).fill(sky),
  water: new Float32Array(w * h).fill(water),
});

const stroke = (over: Partial<MaskStroke>): MaskStroke => ({ target: "sky", dir: 1, amount: 1, feather: 0, dabs: [0.5, 0.5, 0.2], ...over });

describe("readStrokes", () => {
  it("keeps well-formed strokes and drops the rest", () => {
    const good = stroke({ target: "water", dir: -1, amount: 2, feather: -1 });
    const out = readStrokes([good, { target: "cloud", dir: 1, amount: 1, feather: 0, dabs: [] }, { ...good, dabs: [0.1, 0.2] }, null, "x"]);
    expect(out).toEqual([{ ...good, amount: 1, feather: 0 }]);
    expect(readStrokes(undefined)).toEqual([]);
  });
});

describe("applyStrokes", () => {
  it("returns the mask itself with no strokes", () => {
    const m = flat(4, 4, 0.2, 0);
    expect(applyStrokes(m, [])).toBe(m);
  });

  it("adds sky toward 1 under the brush and leaves the rest", () => {
    const m = flat(20, 20, 0.2, 0);
    const out = applyStrokes(m, [stroke({ amount: 0.5 })]);
    expect(out.sky[10 * 20 + 10]).toBeCloseTo(0.6, 5);
    expect(out.sky[0]).toBeCloseTo(0.2, 5);
    expect(m.sky[10 * 20 + 10]).toBeCloseTo(0.2, 5);
    expect(out.water[10 * 20 + 10]).toBe(0);
  });

  it("removes water toward 0 under the brush", () => {
    const out = applyStrokes(flat(20, 20, 0, 0.8), [stroke({ target: "water", dir: -1, amount: 1 })]);
    expect(out.water[10 * 20 + 10]).toBeCloseTo(0, 5);
    expect(out.water[0]).toBeCloseTo(0.8, 5);
  });

  it("lets a stroke's overlapping dabs count once, by the most covering one", () => {
    const one = applyStrokes(flat(20, 20, 0, 0), [stroke({ amount: 0.5 })]);
    const twice = applyStrokes(flat(20, 20, 0, 0), [stroke({ amount: 0.5, dabs: [0.5, 0.5, 0.2, 0.5, 0.5, 0.2] })]);
    expect(twice.sky[10 * 20 + 10]).toBeCloseTo(one.sky[10 * 20 + 10], 6);
  });

  it("fades a feathered dab toward its rim", () => {
    const out = applyStrokes(flat(40, 40, 0, 0), [stroke({ feather: 1, dabs: [0.5, 0.5, 0.25] })]);
    const centre = out.sky[20 * 40 + 20];
    const rim = out.sky[20 * 40 + 28];
    expect(centre).toBeGreaterThan(0.9);
    expect(rim).toBeGreaterThan(0);
    expect(rim).toBeLessThan(centre);
  });
});
