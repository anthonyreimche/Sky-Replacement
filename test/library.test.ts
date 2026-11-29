// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { SKY_MAX_EDGE, SkyLibrary, THUMB_EDGE, skyId, type SkyCodec } from "../src/library/library";
import { MARKER, skyTexture } from "../src/library/texture";
import { memoryStore } from "../src/seg/store";

function codec(): SkyCodec & { prepare: ReturnType<typeof vi.fn> } {
  return {
    prepare: vi.fn(async (file: Blob) => {
      if ((await file.text()) === "not an image") throw new Error("unsupported format");
      return { image: new Blob(["img"]), thumb: new Blob(["thumb"]), width: 300, height: 100 };
    }),
    pixels: async () => ({ data: new Uint8ClampedArray(4).fill(9), width: 1, height: 1 }),
  };
}

const file = (text: string, name = "Golden hour.jpg") => new File([text], name, { type: "image/jpeg" });

function library() {
  let t = 1000;
  const c = codec();
  const lib = new SkyLibrary(memoryStore(), c, () => t++);
  return { lib, c };
}

describe("skyId", () => {
  it("is the first 32 hex digits of the file's SHA-256", async () => {
    expect(await skyId(new Blob(["abc"]))).toBe("ba7816bf8f01cfea414140de5dae2223");
  });
});

describe("SkyLibrary", () => {
  it("adds a sky with its name, size and a thumbnail, brought down to the library's sizes", async () => {
    const { lib, c } = library();
    const sky = await lib.add(file("pixels"));
    expect(sky).toMatchObject({ name: "Golden hour", width: 300, height: 100, added: 1000 });
    expect(sky.id).toBe(await skyId(file("pixels")));
    expect(c.prepare).toHaveBeenCalledWith(expect.any(Blob), SKY_MAX_EDGE, THUMB_EDGE);
    expect(await lib.list()).toHaveLength(1);
  });

  it("finds a file it already holds instead of adding it twice", async () => {
    const { lib, c } = library();
    const a = await lib.add(file("pixels"));
    const b = await lib.add(file("pixels", "copy.jpg"));
    expect(b).toEqual(a);
    expect(c.prepare).toHaveBeenCalledTimes(1);
  });

  it("lists newest first", async () => {
    const { lib } = library();
    await lib.add(file("one", "One.jpg"));
    await lib.add(file("two", "Two.jpg"));
    expect((await lib.list()).map((s) => s.name)).toEqual(["Two", "One"]);
  });

  it("says which file couldn't be read", async () => {
    const { lib } = library();
    await expect(lib.add(file("not an image", "notes.txt"))).rejects.toThrow("notes couldn't be read as an image: unsupported format");
    expect(await lib.list()).toEqual([]);
  });

  it("renames and removes, telling listeners", async () => {
    const { lib } = library();
    const changes = vi.fn();
    lib.onChange(changes);
    const sky = await lib.add(file("pixels"));
    await lib.rename(sky.id, "  Storm  ");
    expect((await lib.get(sky.id))?.name).toBe("Storm");
    await lib.rename(sky.id, "   ");
    expect((await lib.get(sky.id))?.name).toBe("Storm");
    await lib.remove(sky.id);
    expect(await lib.get(sky.id)).toBeNull();
    expect(changes).toHaveBeenCalledTimes(3);
  });

  it("reads a sky's pixels, or null for one it doesn't hold", async () => {
    const { lib } = library();
    const sky = await lib.add(file("pixels"));
    expect(await lib.pixels(sky.id)).toMatchObject({ width: 1, height: 1 });
    expect(await lib.pixels("0".repeat(32))).toBeNull();
  });
});

describe("skyTexture", () => {
  it("lays the sky below one marker row, opaque", () => {
    const tex = skyTexture({ data: new Uint8ClampedArray([10, 20, 30, 0, 40, 50, 60, 7]), width: 2, height: 1 });
    expect(tex.width).toBe(2);
    expect(tex.height).toBe(2);
    expect(tex.format).toBe("rgba8");
    expect(Array.from(tex.data)).toEqual([...MARKER, ...MARKER, 10, 20, 30, 255, 40, 50, 60, 255]);
  });
});
