// Sky Replacement, a Safelight extension (GPL-3.0-or-later).
// A sky image as the stage's sky texture: its 8-bit sRGB rows below one row
// of a marker colour, so the shader can tell a sky that is there from the
// opaque black core draws while the variant is missing or still loading.

import type { StageTextureData } from "../safelight";
import type { Rgba } from "./library";

/** The marker row's texel: magenta at half alpha, which no opaque photo has. */
export const MARKER: readonly number[] = [255, 0, 255, 128];

export function skyTexture(px: Rgba): StageTextureData {
  const { width, height } = px;
  const data = new Uint8Array(4 * width * (height + 1));
  for (let x = 0; x < width; x++) data.set(MARKER, 4 * x);
  for (let i = 0; i < width * height; i++) {
    data[4 * (width + i)] = px.data[4 * i];
    data[4 * (width + i) + 1] = px.data[4 * i + 1];
    data[4 * (width + i) + 2] = px.data[4 * i + 2];
    data[4 * (width + i) + 3] = 255;
  }
  return { data, width, height: height + 1, format: "rgba8", version: 1 };
}
