// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { MODEL, downloadModel, loadModel, sha256Hex } from "../src/seg/model-file";
import { MODEL_SIZE, maskFromLogits, modelInput } from "../src/seg/preprocess";
import { SKY_CLASS } from "../src/seg/mask";
import { memoryStore, modelStore } from "../src/seg/store";

describe("the model file", () => {
  it("is PP-MobileSeg-Base at a pinned revision", () => {
    expect(MODEL.url).toMatch(/^https:\/\/huggingface\.co\/srom5\/pp-mobileseg-base-ade20k-onnx\/resolve\/[0-9a-f]{40}\/pp-mobileseg-base\.onnx$/);
    expect(MODEL.sha256).toMatch(/^[0-9a-f]{64}$/);
  });

  it("refuses a download that isn't the expected file, and keeps nothing", async () => {
    const store = modelStore(memoryStore());
    const network = { fetch: vi.fn(async () => new Response(new Uint8Array([1, 2, 3]))) };
    await expect(downloadModel(network, store)).rejects.toThrow(/isn't the expected file/);
    expect(await store.hasModel(MODEL.sha256)).toBe(false);
  });

  it("says why a download failed", async () => {
    const store = modelStore(memoryStore());
    await expect(downloadModel({ fetch: async () => new Response("", { status: 404 }) }, store)).rejects.toThrow(/answered 404/);
    await expect(
      downloadModel(
        {
          fetch: async () => {
            throw new Error("offline");
          },
        },
        store,
      ),
    ).rejects.toThrow(/offline/);
  });

  it("throws a damaged kept copy away", async () => {
    const kv = memoryStore<ArrayBuffer>();
    const store = modelStore(kv);
    await store.putModel(MODEL.sha256, new Uint8Array([9]).buffer);
    await expect(loadModel(store)).rejects.toThrow(/damaged/);
    expect(await store.hasModel(MODEL.sha256)).toBe(false);
    await expect(loadModel(store)).rejects.toThrow(/isn't downloaded yet/);
  });

  it("hashes as SHA-256", async () => {
    expect(await sha256Hex(new TextEncoder().encode("abc"))).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });
});

describe("modelInput", () => {
  it("stretches the photo to the model's square as three normalized planes", () => {
    const rgba = new Uint8ClampedArray(4 * 4 * 2);
    for (let i = 0; i < 8; i++) rgba.set([255, 0, 124, 255], 4 * i);
    const data = modelInput(rgba, 4, 2);
    const plane = MODEL_SIZE * MODEL_SIZE;
    expect(data.length).toBe(3 * plane);
    expect(data[0]).toBeCloseTo((1 - 0.485) / 0.229, 4);
    expect(data[plane + 77]).toBeCloseTo((0 - 0.456) / 0.224, 4);
    expect(data[2 * plane + plane - 1]).toBeCloseTo((124 / 255 - 0.406) / 0.225, 4);
  });
});

describe("maskFromLogits", () => {
  it("reads the sky from the top half at the photo's aspect", () => {
    const classes = 150;
    const plane = MODEL_SIZE * MODEL_SIZE;
    const logits = new Float32Array(classes * plane);
    for (let y = 0; y < MODEL_SIZE; y++) {
      for (let x = 0; x < MODEL_SIZE; x++) {
        const i = y * MODEL_SIZE + x;
        if (y < MODEL_SIZE / 2) logits[SKY_CLASS * plane + i] = 20;
        else logits[26 * plane + i] = 20;
      }
    }
    // A photo bright above and dark below, 64 × 32.
    const rgba = new Uint8ClampedArray(4 * 64 * 32);
    for (let y = 0; y < 32; y++) for (let x = 0; x < 64; x++) rgba.set(y < 16 ? [220, 230, 250, 255] : [20, 40, 60, 255], 4 * (y * 64 + x));
    const mask = maskFromLogits(logits, classes, rgba, 64, 32);
    expect(mask.width).toBe(64);
    expect(mask.height).toBe(32);
    expect(mask.sky[4 * 64 + 10]).toBeGreaterThan(0.95);
    expect(mask.sky[28 * 64 + 10]).toBeLessThan(0.05);
    expect(mask.water[28 * 64 + 10]).toBeGreaterThan(0.95);
  });
});
