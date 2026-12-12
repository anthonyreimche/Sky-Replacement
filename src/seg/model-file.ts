// Sky Replacement, a Safelight extension (GPL-3.0-or-later).
// The sky model: PP-MobileSeg-Base trained on ADE20K (PaddleSeg, Apache-2.0),
// as an ONNX export. It is fetched once, when the person first asks for a
// detection, from a fixed revision of its Hugging Face repository (through
// Safelight, from the origins the manifest declares), checked against its
// SHA-256 and kept; the kept copy is checked again each time it is loaded.

import { SkyError } from "../message";
import type { NetworkAPI } from "../safelight";
import type { ModelStore } from "./store";

export const MODEL = {
  url: "https://huggingface.co/srom5/pp-mobileseg-base-ade20k-onnx/resolve/3d2263fef56e6e9ad46292c76df5bde354ff9261/pp-mobileseg-base.onnx",
  sha256: "7ce5e6dd5ca4496bab5b995dc14b6c5218d48f75c0abbb5c90093473614c033f",
  bytes: 24_139_151,
} as const;

const DOWNLOAD_TIMEOUT_MS = 15 * 60_000;

export async function sha256Hex(bytes: ArrayBuffer | Uint8Array): Promise<string> {
  // A copy in this realm's own buffer: digest refuses a buffer made in
  // another (a Response's body in a test window, say).
  const own = (bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)).slice();
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", own));
  return Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Downloads the model, checks it and keeps it. Rejects with a reason worded
 *  for the person. */
export async function downloadModel(network: Pick<NetworkAPI, "fetch">, store: ModelStore): Promise<void> {
  let res: Response;
  try {
    res = await network.fetch(MODEL.url, { timeoutMs: DOWNLOAD_TIMEOUT_MS });
  } catch (e) {
    throw new SkyError("The sky model couldn't be downloaded: {reason}", { reason: e instanceof Error ? e : String(e) });
  }
  if (!res.ok) throw new SkyError("The sky model couldn't be downloaded (the server answered {status}).", { status: res.status });
  const bytes = await res.arrayBuffer();
  if ((await sha256Hex(bytes)) !== MODEL.sha256) throw new SkyError("The downloaded sky model isn't the expected file, so it wasn't used.");
  await store.putModel(MODEL.sha256, bytes);
}

/** The kept model, checked again; a damaged copy is thrown away, so the next
 *  detection downloads it anew. */
export async function loadModel(store: ModelStore): Promise<ArrayBuffer> {
  const bytes = await store.getModel(MODEL.sha256);
  if (!bytes) throw new SkyError("Sky Replacement's sky model isn't downloaded yet: choose Detect sky in its panel.");
  if ((await sha256Hex(bytes)) !== MODEL.sha256) {
    await store.deleteModel(MODEL.sha256);
    throw new SkyError("Sky Replacement's kept sky model was damaged and has been removed: choose Detect sky to download it again.");
  }
  return bytes;
}
