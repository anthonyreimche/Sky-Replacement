# Sky Replacement — design (#215)

Agreed 2026-11-29 (model: PP-MobileSeg; mask brush in v1). Built the same day.

## What already exists

- **Lens Blur** (`Lens Blur/src/depth/*`): ONNX Runtime Web worker, a model
  fetched once from a pinned Hugging Face revision with a SHA-256 check and
  kept in IndexedDB, a per-photo map kept with the photo through
  `putPhotoData` and drawn through a per-photo dynamic texture with a provider
  for closed photos. Sky Replacement copies this pattern (same licence,
  GPL-3.0-or-later).
- **Texture Brushes**: an imported library kept in IndexedDB plus settings.
  The sky library follows it.
- **Control Points**: computed uniforms sampled from the `"mask"` capture
  (`captureFloatFrame`), riding the bag without counting as an edit. The
  relight's "old sky" colour is taken the same way.
- Core seams used: `perPhoto` dynamic textures,
  `setStageTextureProvider` with a bag-named variant, `putPhotoData` /
  `getPhotoData`, computed uniforms, `dataKeys`, passes with `reads: "current"`
  (3.2.8); the Slider's and Toggle's own `title` tooltips (3.2.9).

## Behaviour

1. **Sky library.** *Add skies…* imports JPEG, PNG, WebP or AVIF files.
   Each is downscaled to at most 4096 px on its long edge, kept in IndexedDB
   by content hash with a small thumbnail, and listed as a grid of thumbnails
   in the panel. A sky can be renamed or removed. Removing a sky that photos
   use leaves those photos drawing their original sky, with a note in the
   panel ("This photo's sky isn't in your library").
2. **Detect sky.** The first time, this downloads the segmentation model.
   It runs on the open photo's source pixels and gives a soft **sky mask**
   and a soft **water mask**, refined against the photo with a guided filter
   so tree and roof edges follow the photo. The masks are kept with the photo,
   so it is detected once. Choosing a sky on a photo without a mask runs the
   detection first.
3. **Placing the sky.** The sky image covers the frame's width and sits with
   its bottom edge on the photo's horizon: the lowest line of the detected sky.
   **Position** (vertical, then horizontal), **Scale** (100 to 300 %) and
   **Flip** move it. The new sky shows only inside the mask.
4. **Mask edge.** **Edge** grows or shrinks the mask and **Feather** softens
   it. **Horizon** (Horizon blend) fades the new sky into the original over a band above
   the horizon, so the haze there is kept. **Show mask** overlays the mask in
   the live view only.
5. **Sky look.** **Sky exposure** (−3 to +3 EV) and **Amount** (opacity,
   0–100 %). The sky photo is decoded as sRGB, linearised, and placed in
   scene-linear values at its own brightness, scaled by Sky exposure.
6. **Relight.** **Brightness** and **Colour** (0–100 %,
   default 50 %) move everything that isn't sky toward the new sky's
   light: brightness by up to half the EV difference between the new and
   old sky's mean, colour by up to half their chromaticity ratio, with
   luminance kept for the colour part. The old sky's mean comes from the
   photo as edited up to the masks (computed, not an edit); the new sky's
   from the part of the sky image that is shown.
7. **Reflections.** Where the water mask is, the water's own texture is
   kept and its colour and brightness are multiplied by the ratio of the
   new sky to the old sky at the mirrored position (mirrored about the
   waterline, the top of the water), only where that mirrored point is sky.
   So reflected mountains stay, and reflected sky turns into the new sky.
   **Reflection** (0–100 %, default 60 %) and **Ripple blur** (a vertical
   blur of the reflection). Photos without water are unchanged.
   Reflections come from detected water and the Add water brush only.
   Also reflecting areas whose colour matched the mirrored sky was dropped:
   on an overcast day it would recolour grey rocks.
   **Mask brushes:** Add sky, Remove sky, Add water and Remove water over
   the official brush; strokes live in the bag (`strokes`), one undo step
   each.
8. **Rendering.** One stage, `sky-replacement.sky`, in scene-linear,
   priority 20 (ahead of Lens Blur at 30, so the new sky is blurred like the
   old one). It is dormant with no sky chosen. Its pass reads the current
   image, so it can sample the mirrored point. Export, thumbnails and
   headless renders match the live view. `presetScope: "per-image"`.
9. **Paste and sync.** The sky choice and the look sliders paste. The masks
   are the target photo's own; a target with no mask draws no change until
   it is opened and detected (as Lens Blur's depth).

## Data

- Bag: `sky-replacement.sky.*` uniforms, the sky's content hash (data key),
  and computed: horizon, waterline, old-sky mean, new-sky mean.
- Photo data: `sky-mask` blob (`SKM1`, sky and water as u8 planes, source
  hash like Lens Blur's).
- Textures: `mask` (perPhoto, rgba8: r sky, g water) and `sky` (variant =
  content hash, rgba8 sRGB, with a marker row so a missing sky is detected
  in the shader).

## Model

PP-MobileSeg-Base, ADE20K (srom5/pp-mobileseg-base-ade20k-onnx, revision
3d2263f, 24.1 MB, SHA-256 7ce5e6dd…033f, Apache-2.0). Input: 512 × 512,
stretched. Output: 150 logits per pixel; sky = class 2, water = 21 + 26 +
60 + 109 + 128. Checked on real photos: the class order is confirmed, and
it takes about 240 ms per photo on one thread. SegFormer exports (NVIDIA,
non-commercial) and SkyAR (CC BY-NC-SA) were ruled out. The mask is the
model's share resized to the photo (long edge 1024) and pulled onto the
photo's edges by a grey guided filter (r 6, eps 4e-4).

## Tests

- Unit: library store (import, hash, downscale, rename, remove), mask
  encode/decode, guided filter on synthetic edges, horizon and waterline
  from synthetic masks, placement maths, relight gains, reflection ratio, the
  CPU model of the shader for each case, controller (provider for closed
  photos, missing sky, paste without mask), panel states.
- GPU (`npm run test:gpu`): bit-identical at rest, CPU model matches the
  shader, and a cost budget.
- In-app check on the private rig before release.

## Checked

- 109 unit tests, and 7 GPU tests on SwiftShader (the CPU model matches the
  shader).
- In the app 2026-11-29, on the private rig (D3D11, DSC01318.ARW penguins):
  import, model download and detection, Show mask, choosing a sky, the
  brush, and the Library thumbnail (closed-photo path). No console errors.
- Export checked the same day after an app restart (photo closed): a full-size
  JPEG (5496 × 3672) matches Develop, with the sky, reflection, relight and the
  brushed-out water, and a clean ridge edge at 1:1.
- 1.0.1, checked in the app the same day:
  - Paste Settings onto a church photo. Before it was opened, its thumbnail
    kept its own sky and its export stopped with the "open it in Develop"
    note. Opening it found its sky; its thumbnail and export then matched.
  - A Remove sky stroke pasted from another photo is left out on the target
    (no hole, no Clear).
  - With no model kept, a pasted photo offers Detect sky, which downloads the
    model and finds the sky.
  - Tiled detection keeps a harbour lighthouse whole; 1.0.0 had let half the
    new clouds through its column.

## 1.0.1

- Detection over tiles: the whole photo at 512 px, then overlapping 512 px
  tiles at the mask's size, blended with feathered weights. The whole-photo
  pass, widened by 2.4 % of the square, caps what a tile may call sky or water.
  The edges are refined by a colour guided filter (gold stone against a pale
  sky has the same luma). Kept masks are now "SKM2": a 1.0.0 mask reads as none
  and is found again. Detection is about 5 s on one thread (7 model runs).
- Strokes are stamped with a hash of the photo's source when painted, and only
  that photo's strokes are applied. Unstamped strokes (from 1.0.0) still apply.
- Detect sky shows whenever the photo has no mask, a pasted sky included.

## 1.0.2

- The panel follows the kit's spacing: slider groups at a 2 px gap, the panel
  at 6 px. Status text takes the panel's type size, and the progress bar is
  named after the work in hand.
- Slider values show on their step (a preset's 0.15000000000000002 shows as
  0.15); the stored value is left as it is.
- The brush's opacity slider is labelled Opacity, as on the other brushes.
- Sliders and switches carry their tooltips themselves (Safelight 3.2.9's
  `title` on Slider and Toggle) rather than through a wrapping element. Needs
  Safelight 3.2.9.

## 1.1.2

- A photo's mask is keyed by its `fileRevision` too (Safelight 3.3.1), so a file
  saved again at the same size has its sky found again. A photo whose file never
  changed keeps the key, and the kept mask, it had.
- Strokes are marked without the revision, so they stay on the photo. Where the
  file's size changed, its new mask keeps the mark its strokes had before.
- The sky is found only in pixels that arrived after the photo opened or its
  file changed. A frame that measures or exports the open photo waits for a
  detection under way.

## 1.1.3

- A frame that draws the open photo (its grid preview, an export) waits for the
  pixels of a file saved again, rather than being refused.
- `found`, a computed value, names the contents the sky was found in. Storing it
  has core draw the grid preview that was refused while the sky was unknown.

## Later

- A larger guide (2048 px from the "mask" capture) for finer edges.
- Colour decontamination of mask edges (removing the old sky's fringe).
- Moving clouds for time-lapses, with Keyframes.
- Skies taken from photos in the catalogue.
