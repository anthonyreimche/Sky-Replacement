// @vitest-environment node
// The controller over a stand-in host: masks detected once and kept with the
// photo, other photos' masks provided from what they keep, skies from the
// library, and the computed values worked out after commits.

import { describe, expect, it, vi } from "vitest";
import { NO_MASK_YET, SkyController, missingSky, sourceHashOf, sourceKeyOf, type ControllerHost, type PhotoRecord } from "../src/controller";
import { SkyLibrary, type SkyCodec } from "../src/library/library";
import { MARKER } from "../src/library/texture";
import { PARAM, START_AMOUNT } from "../src/params";
import { MASK_DATA_KEY, MASK_PRESENT_ALPHA, encodeMask, type SkyMask } from "../src/seg/mask";
import { MODEL } from "../src/seg/model-file";
import { memoryStore, modelStore } from "../src/seg/store";
import type { StageTextureData } from "../src/safelight";

const OPEN = "photo-open";
const OTHER = "photo-other";

const photos: Record<string, PhotoRecord> = {
  [OPEN]: { id: OPEN, relPath: "a/1.jpg", fileSize: 10, rotation: 0 },
  [OTHER]: { id: OTHER, relPath: "a/2.jpg", fileSize: 20, rotation: 0 },
};

/** 8 × 4: sky in the top two rows, water in the bottom one. */
function sceneMask(): SkyMask {
  const sky = new Float32Array(32);
  const water = new Float32Array(32);
  sky.fill(1, 0, 16);
  water.fill(1, 24, 32);
  return { width: 8, height: 4, sky, water };
}

const codec: SkyCodec = {
  prepare: async () => ({ image: new Blob(["i"]), thumb: new Blob(["t"]), width: 2, height: 1 }),
  // A 2 × 1 sky, sRGB 255,128,0 (both texels).
  pixels: async () => ({ data: new Uint8ClampedArray([255, 128, 0, 255, 255, 128, 0, 255]), width: 2, height: 1 }),
};

function rig(opts: { model?: boolean; openBag?: Record<string, unknown>; kept?: Record<string, Uint8Array>; saved?: Record<string, Record<string, unknown>> } = {}) {
  let bag: Record<string, unknown> = { ...opts.openBag };
  const commits: string[] = [];
  const details: (string | undefined)[] = [];
  const textures = new Map<string, StageTextureData | null>();
  const put: { key: string; data: Uint8Array }[] = [];
  const estimate = vi.fn(async () => sceneMask());
  const kept = { ...opts.kept };
  const host: ControllerHost = {
    photo: (id) => photos[id],
    openPhotoId: () => OPEN,
    openBag: () => bag,
    setBag: (patch) => {
      bag = { ...bag, ...patch };
      for (const [k, v] of Object.entries(patch)) if (v === undefined) delete bag[k];
    },
    commit: async (label, detail) => {
      commits.push(label);
      details.push(detail);
    },
    sourcePixels: () => ({ data: new Uint8ClampedArray(4 * 8 * 4).fill(128), width: 8, height: 4 }),
    savedBag: async (id) => opts.saved?.[id] ?? null,
    photoData: async (key, id) => (key === MASK_DATA_KEY ? (kept[id] ?? null) : null),
    putOpenPhotoData: (key, data) => void put.push({ key, data }),
    setMaskTexture: (id, data) => void textures.set(id, data),
    maskInputKey: async () => "input-1",
    // A frame whose top half (the sky) is (0.5, 0.5, 0.5) and the rest dark.
    captureMask: async () => {
      const data = new Float32Array(4 * 8 * 4);
      for (let i = 0; i < 32; i++) data.set(i < 16 ? [0.5, 0.5, 0.5, 1] : [0.05, 0.05, 0.05, 1], 4 * i);
      return { data, width: 8, height: 4 };
    },
    network: { fetch: async () => new Response("") },
  };
  const models = modelStore(memoryStore());
  if (opts.model !== false) void models.putModel(MODEL.sha256, new ArrayBuffer(1));
  const library = new SkyLibrary(memoryStore(), codec);
  const controller = new SkyController(host, models, library, () => ({ estimate, dispose: () => undefined }));
  return { controller, host, library, commits, details, textures, put, estimate, bag: () => bag };
}

const signal = () => new AbortController().signal;

describe("detecting the open photo's sky", () => {
  it("runs the model once, keeps the mask with the photo and shows it", async () => {
    const r = rig();
    await r.controller.detectOpen();
    expect(r.estimate).toHaveBeenCalledTimes(1);
    expect(r.put.map((p) => p.key)).toEqual([MASK_DATA_KEY]);
    const tex = r.textures.get(OPEN);
    expect(tex?.width).toBe(8);
    expect(tex?.data[3]).toBe(MASK_PRESENT_ALPHA);
    expect(tex?.data[0]).toBe(255);
    await r.controller.detectOpen();
    expect(r.estimate).toHaveBeenCalledTimes(1);
    expect(r.put).toHaveLength(1);
  });

  it("reads a kept mask instead of detecting again", async () => {
    const r = rig({ kept: { [OPEN]: encodeMask(sceneMask(), sourceKeyOf(photos[OPEN])) } });
    await r.controller.detectOpen();
    expect(r.estimate).not.toHaveBeenCalled();
    expect(r.put).toEqual([]);
    expect(r.controller.openMask()?.width).toBe(8);
  });

  it("says the model is needed when it isn't downloaded", async () => {
    const r = rig({ model: false });
    await expect(r.controller.detectOpen()).rejects.toThrow(/isn't downloaded yet/);
  });

  it("detects on opening a photo that was given a sky, when the model is here", async () => {
    const r = rig({ openBag: { [PARAM.sky]: "a".repeat(32), [PARAM.amount]: 100 } });
    await r.controller.syncOpen();
    expect(r.estimate).toHaveBeenCalledTimes(1);
    expect(r.textures.get(OPEN)).toBeTruthy();
  });

  it("leaves a photo without a sky alone on opening", async () => {
    const r = rig();
    await r.controller.syncOpen();
    expect(r.estimate).not.toHaveBeenCalled();
    expect(r.controller.openMask()).toBeNull();
  });
});

describe("choosing a sky", () => {
  it("detects first, then sets the sky at full Amount as one step, then works out the values", async () => {
    const r = rig();
    const sky = await r.library.add(new File(["x"], "Dusk.jpg"));
    await r.controller.chooseSky(sky.id, "Sky Replacement: Dusk");
    expect(r.bag()[PARAM.sky]).toBe(sky.id);
    expect(r.bag()[PARAM.amount]).toBe(START_AMOUNT);
    expect(r.details[0]).toBe("New sky · Amount 100");
    expect(r.commits).toEqual(["Sky Replacement: Dusk", "Sky Replacement: sky colours"]);
    const geo = r.bag()[PARAM.geo] as number[];
    expect(geo[0]).toBeCloseTo(2, 6);
    expect(geo[1]).toBeCloseTo(0.5, 6);
    expect(geo[2]).toBeCloseTo(0.75, 6);
    expect(geo[3]).toBe(1);
    expect(r.bag()[PARAM.oldSky]).toEqual([0.5, 0.5, 0.5, 1]);
    const newSky = r.bag()[PARAM.newSky] as number[];
    expect(newSky[0]).toBeCloseTo(1, 5);
    expect(newSky[2]).toBeCloseTo(0, 5);
  });

  it("stores nothing more when the values haven't changed", async () => {
    const r = rig();
    const sky = await r.library.add(new File(["x"], "Dusk.jpg"));
    await r.controller.chooseSky(sky.id, "Sky Replacement: Dusk");
    r.commits.length = 0;
    await r.controller.refreshValues();
    expect(r.commits).toEqual([]);
  });

  it("keeps an Amount already set", async () => {
    const r = rig({ openBag: { [PARAM.amount]: 40 } });
    const sky = await r.library.add(new File(["x"], "Dusk.jpg"));
    await r.controller.chooseSky(sky.id, "Sky");
    expect(r.bag()[PARAM.amount]).toBe(40);
    expect(r.details[0]).toBe("New sky");
  });

  it("takes the sky off", async () => {
    const r = rig({ openBag: { [PARAM.sky]: "b".repeat(32), [PARAM.amount]: 100, [PARAM.edge]: 10 } });
    await r.controller.removeSky();
    expect(r.bag()[PARAM.sky]).toBeUndefined();
    expect(r.bag()[PARAM.amount]).toBeUndefined();
    expect(r.bag()[PARAM.edge]).toBe(10);
    expect(r.details).toEqual(["Sky removed · Amount 0"]);
  });
});

describe("painting the mask", () => {
  it("shows strokes as they are painted and works out the values once committed", async () => {
    const r = rig();
    await r.controller.detectOpen();
    r.commits.length = 0;
    const stroke = { target: "sky" as const, dir: 1 as const, amount: 1, feather: 0, dabs: [0.5, 0.9, 0.2] };
    await r.controller.paint([stroke]);
    expect(r.textures.get(OPEN)?.data[4 * (3 * 8 + 4)]).toBe(255);
    expect(r.commits).toEqual([]);
    await r.controller.paint([stroke], "Sky Replacement: Add sky");
    expect(r.commits[0]).toBe("Sky Replacement: Add sky");
    expect(r.bag()[PARAM.strokes]).toEqual([{ ...stroke, src: sourceHashOf(photos[OPEN]) }]);
    // The stroke reached the bottom row: the horizon is now the frame's foot.
    expect((r.bag()[PARAM.geo] as number[])[1]).toBeCloseTo(1, 6);
  });
});

describe("strokes belong to the photo they were painted on", () => {
  const stroke = { target: "water" as const, dir: -1 as const, amount: 1, feather: 0, dabs: [0.5, 0.9, 0.5] };
  const kept = () => ({ [OPEN]: encodeMask(sceneMask(), sourceKeyOf(photos[OPEN])), [OTHER]: encodeMask(sceneMask(), sourceKeyOf(photos[OTHER])) });

  it("leaves out strokes pasted from another photo, on the open photo and a closed one", async () => {
    const pasted = [{ ...stroke, src: sourceHashOf(photos[OTHER]) }];
    const r = rig({ kept: kept(), openBag: { [PARAM.strokes]: pasted }, saved: { [OTHER]: { [PARAM.strokes]: [{ ...stroke, src: sourceHashOf(photos[OPEN]) }] } } });
    await r.controller.syncOpen();
    expect(r.textures.get(OPEN)?.data[4 * (3 * 8 + 4) + 1]).toBe(255);
    expect(r.controller.ownStrokes(r.bag())).toEqual([]);
    const other = await r.controller.provideMask(OTHER, signal());
    expect(other?.data[4 * (3 * 8 + 4) + 1]).toBe(255);
  });

  it("applies the photo's own strokes, and those from before strokes were marked", async () => {
    const r = rig({ kept: kept(), openBag: { [PARAM.strokes]: [stroke] } });
    await r.controller.syncOpen();
    expect(r.textures.get(OPEN)?.data[4 * (3 * 8 + 4) + 1]).toBe(0);
  });

  it("drops another photo's strokes from the edit once this one is painted", async () => {
    const foreign = { ...stroke, src: sourceHashOf(photos[OTHER]) };
    const r = rig({ kept: kept(), openBag: { [PARAM.strokes]: [foreign] } });
    await r.controller.syncOpen();
    const mine = { ...stroke, target: "sky" as const, dir: 1 as const };
    await r.controller.paint([foreign, mine], "Sky Replacement: Add sky");
    expect(r.bag()[PARAM.strokes]).toEqual([{ ...mine, src: sourceHashOf(photos[OPEN]) }]);
  });
});

describe("other photos' masks", () => {
  it("are drawn from what each keeps, with its own strokes", async () => {
    const strokes = [{ target: "water", dir: -1, amount: 1, feather: 0, dabs: [0.5, 0.9, 0.5] }];
    const r = rig({ kept: { [OTHER]: encodeMask(sceneMask(), sourceKeyOf(photos[OTHER])) }, saved: { [OTHER]: { [PARAM.strokes]: strokes } } });
    const tex = await r.controller.provideMask(OTHER, signal());
    expect(tex?.width).toBe(8);
    expect(tex?.data[4 * (3 * 8 + 4) + 1]).toBe(0);
    expect(r.estimate).not.toHaveBeenCalled();
  });

  it("are refused for a photo given a sky without one of its own, and absent otherwise", async () => {
    const r = rig({ saved: { [OTHER]: { [PARAM.sky]: "c".repeat(32), [PARAM.amount]: 100 } } });
    await expect(r.controller.provideMask(OTHER, signal())).rejects.toThrow(NO_MASK_YET);
    const plain = rig();
    await expect(plain.controller.provideMask(OTHER, signal())).resolves.toBeNull();
  });
});

describe("sky textures", () => {
  it("are read from the library below the marker row", async () => {
    const r = rig();
    const sky = await r.library.add(new File(["x"], "Dusk.jpg"));
    const tex = await r.controller.provideSky(sky.id, signal());
    expect(tex?.height).toBe(2);
    expect(Array.from(tex?.data.slice(0, 4) ?? [])).toEqual(MARKER);
  });

  it("are refused, saying so, for a sky the library doesn't hold", async () => {
    const r = rig();
    const id = "d".repeat(32);
    await expect(r.controller.provideSky(id, signal())).rejects.toThrow(missingSky(id));
  });
});
