// @vitest-environment node
import { describe, expect, it } from "vitest";
import { srgbToLinear } from "../src/look";
import { newSkyMean, oldSkyMean } from "../src/means";
import type { SkyMask } from "../src/seg/mask";

/** A 20 × 10 mask: sky in the top half. */
function topHalf(): SkyMask {
  const sky = new Float32Array(200);
  sky.fill(1, 0, 100);
  return { width: 20, height: 10, sky, water: new Float32Array(200) };
}

describe("oldSkyMean", () => {
  it("averages the frame over the sky only", () => {
    // A 40 × 20 frame: (0.8, 0.9, 1) above, (0.1, 0.1, 0.1) below.
    const data = new Float32Array(4 * 40 * 20);
    for (let y = 0; y < 20; y++) for (let x = 0; x < 40; x++) data.set(y < 10 ? [0.8, 0.9, 1, 1] : [0.1, 0.1, 0.1, 1], 4 * (y * 40 + x));
    const mean = oldSkyMean({ data, width: 40, height: 20 }, topHalf());
    expect(mean?.[0]).toBeCloseTo(0.8, 6);
    expect(mean?.[1]).toBeCloseTo(0.9, 6);
    expect(mean?.[2]).toBeCloseTo(1, 6);
  });

  it("is null for a photo without sky", () => {
    const mask = topHalf();
    mask.sky.fill(0);
    expect(oldSkyMean({ data: new Float32Array(4 * 4), width: 2, height: 2 }, mask)).toBeNull();
  });
});

describe("newSkyMean", () => {
  it("averages, linearized, the part of the sky image that shows", () => {
    // A 2 × 2 sky: its top row white, its bottom row mid grey (sRGB 128).
    // The frame is 2:1, horizon 0.5, so the 1:1 sky is 2 high from its
    // bottom at 0.5: only its bottom quarter shows, all of it grey.
    const data = new Uint8ClampedArray([255, 255, 255, 255, 255, 255, 255, 255, 128, 128, 128, 255, 128, 128, 128, 255]);
    const mean = newSkyMean({ data, width: 2, height: 2 }, topHalf(), { aspect: 2, horizon: 0.5, skyAspect: 1, scale: 100, posX: 0, posY: 0, flip: false });
    const grey = srgbToLinear(128 / 255);
    mean?.forEach((c) => expect(c).toBeCloseTo(grey, 6));
  });
});
