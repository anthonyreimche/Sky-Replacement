# Sky Replacement

A Safelight extension that swaps the sky for one from your own library. It finds the sky and any water in the photo, places the new sky on the horizon, carries it into reflections, and relights the rest of the scene toward the new sky's brightness and colour.

The sky and water are found on your computer, by a small model that runs on the processor. Your photos and skies are never uploaded.

## How to use it

1. Open **Sky Replacement** in Develop.
2. Click **Detect sky** to find the photo's sky and water. The first time, Sky Replacement downloads its sky model (about 24 MB) and keeps it. It looks at the whole photo and then at it in overlapping parts, so a lighthouse, a mast or a spire stays whole. That takes a few seconds and happens once per photo: the result is kept with the photo. Choosing a sky on a photo that hasn't been detected yet runs the detection first.
3. Click **Add skies…** and choose sky photos: JPEG, PNG, WebP or AVIF. They are kept in your library on this computer, brought down to 4096 px on the long edge.
4. Click a sky to lay it over the photo. Below the skies, the chosen sky's name can be edited, and **Remove** takes it out of your library. **No sky** takes the new sky off the photo; its settings and brush strokes are kept.
5. Adjust the new sky:
   - **Amount**: how much of the new sky, its relight and its reflection is laid over the photo.
   - **Sky exposure**: brighter or darker, in stops.
   - **Scale**, **Horizontal** and **Vertical**: the sky sits with its bottom on the horizon and covers the frame; Scale enlarges it about the horizon, and the other two move it as far as it reaches past the frame.
   - **Flip**: mirror it left to right.

![One click lays a golden sky over a castle under a plain one, and a second click changes it to a pink evening; the stone takes some of each sky's light.](media/clip-new-sky.webp)

### The edge

- **Edge** grows or shrinks the sky's outline, and **Feather** softens it.
- **Horizon** fades the new sky into the photo's own just above the horizon, so the haze there stays.
- **Show mask** draws the sky in blue and the water in green over the photo. Only the view changes.
- **Add sky**, **Remove sky**, **Add water** and **Remove water** are brushes for where the detection is wrong. Use Add water for wet sand, puddles or anything else that mirrors the sky. While a brush is held, **Size**, **Feather** and **Opacity** set its size, how softly its edge fades, and how far one stroke moves the mask.
- Each stroke is one undo step; **Clear** removes them all.

### Relight and reflection

- **Brightness** and **Colour** under Relight move the rest of the photo toward the new sky's light. At 100 % the scene moves half of the way the sky did: a sky two stops darker darkens it by one stop.
- **Reflection** shows the new sky in the water. The water's own ripples and shading are kept, and only what it reflects of the sky changes, so reflected mountains or boats stay as they are.
- **Ripple blur** softens the reflection up and down, as moving water does.

## Things to know

- Sky Replacement works in linear light, early in the scene-linear phase, so the tone mapping, the colour tools and Lens Blur all treat the new sky as part of the photo. Export matches what you see.
- Your sky library lives on this computer. A photo given a sky here shows its own sky on another computer until you add the same image there. Paste Settings carries the sky and its settings to other photos; each photo's sky is found when you open it, and until then exporting that photo stops with a note saying so. Brush strokes stay with the photo they were painted on: pasted onto another photo, they are left out there.
- When you save a photo's file again in another app, its sky is found again the next time it is open in Develop, and your sky, settings and brush strokes stay. Until then, its Library preview shows the photo as saved. On Safelight before 3.3.1, a file saved again at exactly the same size isn't noticed.
- Removing a sky from the library leaves the photos that used it showing their own sky.
- The sky photo is read as sRGB and placed at its own brightness. Use Sky exposure to match it to the scene.
- When Fill Edges fills the corners a straighten leaves empty, the new sky carries straight on into them (Safelight 3.3.1 or newer). Where the sky photo ends at the photo's edge, it goes on mirrored; raise Scale if that shows.
- At Amount 0, Sky Replacement costs nothing: the renderer leaves it out.

## Languages

From 1.1.0, on Safelight 3.2.11 or newer, the panel and what it says when something goes wrong (an export's note included) follow Safelight's language: English, French, German, Simplified Chinese and Traditional Chinese. The translations are in `locales/`, keyed by the English text. Undo's step names stay in English, because they are saved with the edit.

## The model

PP-MobileSeg-Base from PaddleSeg, trained on ADE20K, licensed under Apache-2.0. It is downloaded from Hugging Face at a fixed revision, checked against its SHA-256, and kept in the app's storage. See `THIRD-PARTY-NOTICES.md`.

## Licence

GPL-3.0-or-later. See `LICENSE`.
