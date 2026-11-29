import { describe, expect, it } from "vitest";
import { compositePixel, edgeRemap, horizonFade, luma, reflectionAt, relightGain, srgbToLinear } from "../src/look";
import { DEFAULTS, type Params } from "../src/params";

const P = (over: Partial<Params> = {}): Params => ({ ...DEFAULTS, amount: 100, ...over });
type V3 = [number, number, number];

describe("edgeRemap", () => {
  it("keeps a sure sky and a sure foreground", () => {
    for (const feather of [0, 50, 100]) {
      expect(edgeRemap(1, 0, feather)).toBeCloseTo(1, 6);
      expect(edgeRemap(0, 0, feather)).toBeCloseTo(0, 6);
    }
  });

  it("puts the edge at one half by default and moves it with Edge", () => {
    expect(edgeRemap(0.5, 0, 50)).toBeCloseTo(0.5, 6);
    expect(edgeRemap(0.5, 50, 50)).toBeGreaterThan(0.5);
    expect(edgeRemap(0.5, -50, 50)).toBeLessThan(0.5);
  });

  it("hardens the edge as Feather falls", () => {
    expect(edgeRemap(0.6, 0, 0)).toBeGreaterThan(edgeRemap(0.6, 0, 100));
    expect(edgeRemap(0.6, 0, 0)).toBeCloseTo(1, 6);
  });
});

describe("horizonFade", () => {
  it("is 1 with no blend", () => {
    expect(horizonFade(0.6, 0.6, 0)).toBe(1);
  });

  it("runs from the original sky at the horizon to the new one above the band", () => {
    expect(horizonFade(0.6, 0.6, 50)).toBeCloseTo(0, 6);
    expect(horizonFade(0.1, 0.6, 50)).toBeCloseTo(1, 6);
    const mid = horizonFade(0.6 - 0.045, 0.6, 50);
    expect(mid).toBeGreaterThan(0.2);
    expect(mid).toBeLessThan(0.8);
  });
});

describe("relightGain", () => {
  const blue: V3 = [0.3, 0.5, 0.9];

  it("is 1 when the relight is off or the skies match", () => {
    const g0 = relightGain(blue, [0.9, 0.4, 0.1], P({ relightBrightness: 0, relightColour: 0 }));
    g0.forEach((v) => expect(v).toBeCloseTo(1, 6));
    relightGain(blue, blue, P()).forEach((v) => expect(v).toBeCloseTo(1, 6));
  });

  it("moves brightness by the share of the sky's change in stops", () => {
    const old: V3 = [0.4, 0.4, 0.4];
    const darker: V3 = [0.1, 0.1, 0.1]; // two stops darker
    const g = relightGain(old, darker, P({ relightBrightness: 100, relightColour: 0 }));
    g.forEach((v) => expect(v).toBeCloseTo(0.5, 5)); // half of the change: one stop
    const h = relightGain(old, darker, P({ relightBrightness: 50, relightColour: 0 }));
    h.forEach((v) => expect(v).toBeCloseTo(2 ** -0.5, 5));
  });

  it("counts Sky exposure in the new sky's brightness", () => {
    const grey: V3 = [0.2, 0.2, 0.2];
    const g = relightGain(grey, grey, P({ exposure: 2, relightBrightness: 100, relightColour: 0 }));
    g.forEach((v) => expect(v).toBeCloseTo(2, 5));
  });

  it("tints toward the new sky's colour without changing brightness", () => {
    const warm: V3 = [0.9, 0.5, 0.2];
    const g = relightGain([0.5, 0.5, 0.5], warm, P({ relightBrightness: 0, relightColour: 100 }));
    expect(g[0]).toBeGreaterThan(1);
    expect(g[2]).toBeLessThan(1);
    expect(luma(g)).toBeCloseTo(1, 5);
  });

  it("scales with Amount", () => {
    const g = relightGain([0.4, 0.4, 0.4], [0.1, 0.1, 0.1], P({ amount: 50, relightBrightness: 100, relightColour: 0 }));
    g.forEach((v) => expect(v).toBeCloseTo(2 ** -0.5, 5));
  });

  it("caps the change at two stops", () => {
    const g = relightGain([1, 1, 1], [0.001, 0.001, 0.001], P({ relightBrightness: 100, relightColour: 0 }));
    g.forEach((v) => expect(v).toBeCloseTo(0.25, 5));
  });
});

describe("reflectionAt", () => {
  const base = { oldSky: [0.8, 0.8, 0.8] as V3, newSky: [0.4, 0.2, 0.1] as V3, skyAtMirror: 1, water: 1 };

  it("is the new sky over the old where the mirrored point is sky, over water", () => {
    const r = reflectionAt({ ...base, params: P({ reflection: 100 }) });
    expect(r.gain[0]).toBeCloseTo(0.5, 6);
    expect(r.gain[1]).toBeCloseTo(0.25, 6);
    expect(r.gain[2]).toBeCloseTo(0.125, 6);
    expect(r.weight).toBeCloseTo(1, 6);
  });

  it("weighs by Reflection, Amount, the water and the sky at the mirrored point", () => {
    expect(reflectionAt({ ...base, params: P({ reflection: 60 }) }).weight).toBeCloseTo(0.6, 6);
    expect(reflectionAt({ ...base, params: P({ reflection: 100, amount: 50 }) }).weight).toBeCloseTo(0.5, 6);
    expect(reflectionAt({ ...base, water: 0, params: P({ reflection: 100 }) }).weight).toBe(0);
    expect(reflectionAt({ ...base, skyAtMirror: 0, params: P({ reflection: 100 }) }).weight).toBe(0);
  });

  it("bounds the ratio where the old sky is black", () => {
    const r = reflectionAt({ ...base, oldSky: [0, 0, 0], newSky: [1, 1, 1], params: P({ reflection: 100 }) });
    r.gain.forEach((v) => expect(v).toBe(16));
  });

  it("counts Sky exposure", () => {
    const r = reflectionAt({ ...base, oldSky: [0.2, 0.2, 0.2], newSky: [0.2, 0.2, 0.2], params: P({ reflection: 100, exposure: 1 }) });
    r.gain.forEach((v) => expect(v).toBeCloseTo(2, 6));
  });
});

describe("compositePixel", () => {
  const sky: V3 = [0.6, 0.3, 0.1];

  it("replaces a sure sky above the horizon band", () => {
    const out = compositePixel({ lin: [0.9, 0.9, 1], v: 0.1, sky, mask: 1, horizon: 0.6, relight: [1, 1, 1], reflection: null, params: P() });
    out.forEach((v, i) => expect(v).toBeCloseTo(sky[i], 6));
  });

  it("relights the foreground and lays the reflection over it", () => {
    const lin: V3 = [0.2, 0.2, 0.2];
    const relit = compositePixel({ lin, v: 0.8, sky, mask: 0, horizon: 0.6, relight: [2, 1, 0.5], reflection: null, params: P() });
    expect(relit).toEqual([0.4, 0.2, 0.1]);
    const reflected = compositePixel({
      lin,
      v: 0.8,
      sky,
      mask: 0,
      horizon: 0.6,
      relight: [2, 1, 0.5],
      reflection: { gain: [0.5, 0.5, 0.5], weight: 1 },
      params: P(),
    });
    reflected.forEach((v) => expect(v).toBeCloseTo(0.1, 6));
  });

  it("scales the new sky by Sky exposure and mixes by Amount", () => {
    const out = compositePixel({ lin: [0, 0, 0], v: 0.1, sky, mask: 1, horizon: 0.6, relight: [1, 1, 1], reflection: null, params: P({ amount: 50, exposure: 1 }) });
    out.forEach((v, i) => expect(v).toBeCloseTo(sky[i], 6));
  });
});

describe("srgbToLinear", () => {
  it("is the sRGB curve", () => {
    expect(srgbToLinear(0)).toBe(0);
    expect(srgbToLinear(1)).toBeCloseTo(1, 6);
    expect(srgbToLinear(0.5)).toBeCloseTo(0.214, 3);
    expect(srgbToLinear(0.02)).toBeCloseTo(0.02 / 12.92, 6);
  });
});
