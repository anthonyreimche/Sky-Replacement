// Sky Replacement, a Safelight extension (GPL-3.0-or-later).
// Reading and writing sky images in the window: whatever the window decodes
// (JPEG, PNG, WebP, AVIF), kept as JPEG.

import { SkyError } from "../message";
import type { Rgba, SkyCodec } from "./library";

const fit = (w: number, h: number, edge: number) => {
  const s = Math.min(1, edge / Math.max(w, h));
  return { width: Math.max(1, Math.round(w * s)), height: Math.max(1, Math.round(h * s)) };
};

async function draw(bitmap: ImageBitmap, edge: number): Promise<OffscreenCanvas> {
  const size = fit(bitmap.width, bitmap.height, edge);
  const canvas = new OffscreenCanvas(size.width, size.height);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new SkyError("the window couldn't draw it");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, size.width, size.height);
  return canvas;
}

export const windowCodec: SkyCodec = {
  async prepare(file, maxEdge, thumbEdge) {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image", colorSpaceConversion: "default" });
    try {
      const full = await draw(bitmap, maxEdge);
      const thumb = await draw(bitmap, thumbEdge);
      return {
        image: await full.convertToBlob({ type: "image/jpeg", quality: 0.92 }),
        thumb: await thumb.convertToBlob({ type: "image/jpeg", quality: 0.85 }),
        width: full.width,
        height: full.height,
      };
    } finally {
      bitmap.close();
    }
  },
  async pixels(image, maxEdge): Promise<Rgba> {
    const bitmap = await createImageBitmap(image);
    try {
      const canvas = await draw(bitmap, maxEdge ?? Math.max(bitmap.width, bitmap.height));
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new SkyError("the window couldn't read the sky");
      return { data: ctx.getImageData(0, 0, canvas.width, canvas.height).data, width: canvas.width, height: canvas.height };
    } finally {
      bitmap.close();
    }
  },
};
