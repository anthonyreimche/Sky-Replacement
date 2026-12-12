// Sky Replacement, a Safelight extension (GPL-3.0-or-later).
// The person's sky library, kept in the app's IndexedDB. Each sky is kept as
// imported, brought down to SKY_MAX_EDGE on its long edge, with a thumbnail
// for the panel, under an id made from the file's bytes: importing the same
// file again finds the sky already there. Photos name their sky by that id,
// so a photo given a sky on this computer finds it in this library only.

import { SkyError } from "../message";
import { sha256Hex } from "../seg/model-file";
import type { KeyValueStore } from "../seg/store";

export const SKY_MAX_EDGE = 4096;
export const THUMB_EDGE = 192;

export interface SkyRecord {
  id: string;
  name: string;
  width: number;
  height: number;
  /** The image, at most SKY_MAX_EDGE on its long edge. */
  image: Blob;
  thumb: Blob;
  /** When it was added (ms since the epoch); the library lists newest first. */
  added: number;
}

export interface Rgba {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

/** Decoding and encoding images, which the window does (codec.ts). */
export interface SkyCodec {
  /** `file` brought to at most `maxEdge` on its long edge, and a thumbnail at
   *  most `thumbEdge`; rejects when it isn't an image the window can read. */
  prepare(file: Blob, maxEdge: number, thumbEdge: number): Promise<{ image: Blob; thumb: Blob; width: number; height: number }>;
  /** An image's pixels, at most `maxEdge` on the long edge when given. */
  pixels(image: Blob, maxEdge?: number): Promise<Rgba>;
}

/** The id of a file's bytes: the first 32 hex digits of their SHA-256. */
export async function skyId(file: Blob): Promise<string> {
  return (await sha256Hex(new Uint8Array(await file.arrayBuffer()))).slice(0, 32);
}

const nameOf = (file: Blob): string => {
  const name = file instanceof File ? file.name.replace(/\.[^.]+$/, "").trim() : "";
  return name || "Sky";
};

export class SkyLibrary {
  private readonly listeners = new Set<() => void>();

  constructor(
    private readonly store: KeyValueStore<SkyRecord>,
    private readonly codec: SkyCodec,
    private readonly now: () => number = Date.now,
  ) {}

  /** Calls `listener` when the library changes; returns the unsubscribe. */
  onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private changed(): void {
    for (const l of this.listeners) l();
  }

  /** Every sky, newest first. */
  async list(): Promise<SkyRecord[]> {
    return (await this.store.all()).sort((a, b) => b.added - a.added);
  }

  get(id: string): Promise<SkyRecord | null> {
    return this.store.get(id);
  }

  /** Adds `file`, or finds it already there. Rejects, worded for the person,
   *  when it isn't an image that can be read. */
  async add(file: Blob): Promise<SkyRecord> {
    const id = await skyId(file);
    const kept = await this.store.get(id);
    if (kept) return kept;
    let prepared: Awaited<ReturnType<SkyCodec["prepare"]>>;
    try {
      prepared = await this.codec.prepare(file, SKY_MAX_EDGE, THUMB_EDGE);
    } catch (e) {
      throw new SkyError("{name} couldn't be read as an image: {reason}", { name: nameOf(file), reason: e instanceof Error ? e : String(e) });
    }
    const record: SkyRecord = { id, name: nameOf(file), ...prepared, added: this.now() };
    await this.store.put(id, record);
    this.changed();
    return record;
  }

  async rename(id: string, name: string): Promise<void> {
    const kept = await this.store.get(id);
    const trimmed = name.trim();
    if (!kept || !trimmed || trimmed === kept.name) return;
    await this.store.put(id, { ...kept, name: trimmed });
    this.changed();
  }

  async remove(id: string): Promise<void> {
    await this.store.delete(id);
    this.changed();
  }

  /** The sky's pixels, at most `maxEdge` on the long edge when given; null
   *  when the library doesn't hold it. */
  async pixels(id: string, maxEdge?: number): Promise<Rgba | null> {
    const kept = await this.store.get(id);
    return kept ? this.codec.pixels(kept.image, maxEdge) : null;
  }
}
