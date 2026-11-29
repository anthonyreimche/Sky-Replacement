import { describe, expect, it } from "vitest";
import type { SkyMask } from "../src/seg/mask";
import { horizonOf, skyRect, skyUv, waterlineOf } from "../src/placement";

/** A mask whose rows above `skyRows` are sky and below `waterFrom` water. */
function banded(w: number, h: number, skyRows: number, waterFrom: number): SkyMask {
  const sky = new Float32Array(w * h);
  const water = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    sky.fill(y < skyRows ? 1 : 0, y * w, (y + 1) * w);
    water.fill(y >= waterFrom ? 1 : 0, y * w, (y + 1) * w);
  }
  return { width: w, height: h, sky, water };
}

describe("horizonOf", () => {
  it("is the bottom of the lowest sky", () => {
    expect(horizonOf(banded(10, 100, 40, 100))).toBeCloseTo(0.4, 6);
  });

  it("follows the lowest sky across the frame, not a tall building's top", () => {
    const m = banded(100, 100, 40, 100);
    // A building fills columns 20 to 59 up to row 10.
    for (let y = 10; y < 40; y++) for (let x = 20; x < 60; x++) m.sky[y * 100 + x] = 0;
    expect(horizonOf(m)).toBeCloseTo(0.4, 6);
  });

  it("ignores a stray sky speck far below in a single column", () => {
    const m = banded(200, 100, 40, 100);
    m.sky[90 * 200 + 7] = 1;
    expect(horizonOf(m)).toBeCloseTo(0.4, 6);
  });

  it("is null when there is no sky", () => {
    expect(horizonOf(banded(10, 10, 0, 10))).toBeNull();
  });
});

describe("waterlineOf", () => {
  it("is the top of the water below the horizon", () => {
    expect(waterlineOf(banded(10, 100, 40, 55), 0.4)).toBeCloseTo(0.55, 6);
  });

  it("is the horizon when the photo holds (almost) no water", () => {
    expect(waterlineOf(banded(100, 100, 40, 100), 0.4)).toBeCloseTo(0.4, 6);
    const m = banded(100, 100, 40, 100);
    m.water[70 * 100 + 3] = 1;
    expect(waterlineOf(m, 0.4)).toBeCloseTo(0.4, 6);
  });

  it("never rises above the horizon", () => {
    expect(waterlineOf(banded(10, 100, 40, 20), 0.4)).toBeCloseTo(0.4, 6);
  });
});

describe("skyRect", () => {
  it("covers the frame's width with its bottom on the horizon", () => {
    // A 3:2 frame (aspect 1.5), horizon at 0.6, a 2:1 sky: 1.5 wide is 0.75 high.
    const r = skyRect({ aspect: 1.5, horizon: 0.6, skyAspect: 2, scale: 100, posX: 0, posY: 0 });
    expect(r.width).toBeCloseTo(1.5, 6);
    expect(r.height).toBeCloseTo(0.75, 6);
    expect(r.left).toBeCloseTo(0, 6);
    expect(r.top + r.height).toBeCloseTo(0.6, 6);
  });

  it("grows to reach the frame's top when the sky is too short", () => {
    // A 4:1 sky across a 1.5 frame is 0.375 high, short of a 0.6 horizon.
    const r = skyRect({ aspect: 1.5, horizon: 0.6, skyAspect: 4, scale: 100, posX: 0, posY: 0 });
    expect(r.height).toBeCloseTo(0.6, 6);
    expect(r.width).toBeCloseTo(2.4, 6);
    expect(r.top).toBeCloseTo(0, 6);
    expect(r.left + r.width / 2).toBeCloseTo(0.75, 6);
  });

  it("scales about the horizon and moves within what overhangs the frame", () => {
    const base = { aspect: 1.5, horizon: 0.6, skyAspect: 2 };
    const r = skyRect({ ...base, scale: 200, posX: 100, posY: 100 });
    expect(r.height).toBeCloseTo(1.5, 6);
    expect(r.width).toBeCloseTo(3, 6);
    // Right as far as the left edge reaches the frame's left edge.
    expect(r.left).toBeCloseTo(0, 6);
    // Down as far as the top reaches the frame's top.
    expect(r.top).toBeCloseTo(0, 6);
    const l = skyRect({ ...base, scale: 200, posX: -100, posY: 0 });
    expect(l.left + l.width).toBeCloseTo(1.5, 6);
    expect(l.top + l.height).toBeCloseTo(0.6, 6);
  });
});

describe("skyUv", () => {
  const r = skyRect({ aspect: 1.5, horizon: 0.6, skyAspect: 2, scale: 100, posX: 0, posY: 0 });

  it("maps the frame onto the sky image", () => {
    expect(skyUv(0, 0.6, r, 1.5, false)).toEqual([0, 1]);
    const [u, v] = skyUv(1, 0.6 - 0.375, r, 1.5, false);
    expect(u).toBeCloseTo(1, 6);
    expect(v).toBeCloseTo(0.5, 6);
  });

  it("mirrors with flip and clamps outside the image", () => {
    expect(skyUv(0, 0.6, r, 1.5, true)[0]).toBeCloseTo(1, 6);
    expect(skyUv(0.5, 0.9, r, 1.5, false)[1]).toBe(1);
    expect(skyUv(0.5, 0, r, 1.5, false)[1]).toBeCloseTo(0.2, 6);
  });
});
