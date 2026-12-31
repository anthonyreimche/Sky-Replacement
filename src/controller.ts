// Sky Replacement, a Safelight extension (GPL-3.0-or-later).
// Each photo's masks, the sky textures, and the values the stage works out.
//
// The mask texture is per photo: every frame of a photo, in Develop,
// thumbnails, exports and headless renders, draws the variant named by the
// photo's id. The open photo's is set as it is edited (syncOpen); core asks
// provideMask() for any other photo's. A photo's mask is detected once, kept
// with the photo (a virtual copy shares its original's) and has the photo's
// own strokes laid over it. The sky texture's variant is the sky's library
// id, which the photo's bag names; provideSky() reads it from the library.
//
// The computed values (geo, oldSky, newSky) are worked out for the open
// photo after each commit (refreshValues) and stored without counting as an
// edit, so exports and thumbnails draw them as Develop did. With them goes which
// contents of a file saved again the sky was found in (PARAM.found), so the grid
// preview, refused until then, is drawn.

import { horizonOf, waterlineOf } from "./placement";
import type { Rgba, SkyLibrary } from "./library/library";
import { skyTexture } from "./library/texture";
import { newSkyMean, oldSkyMean, type FloatPixels } from "./means";
import { SkyError } from "./message";
import { PARAM, START_AMOUNT, readParams, readVec4, skyOf, type Bag, type Vec4 } from "./params";
import { WorkerEstimator, type Pixels, type SkyEstimator } from "./seg/estimator";
import { MASK_DATA_KEY, decodeMask, encodeMask, hash32, keptHashes, maskTexture, type SkyMask } from "./seg/mask";
import { MODEL, downloadModel, loadModel } from "./seg/model-file";
import type { ModelStore } from "./seg/store";
import { applyStrokes, readStrokes, type MaskStroke } from "./seg/strokes";
import type { CatalogPhoto, NetworkAPI, StageTextureData } from "./safelight";

/** Safelight before 3.3.1 gives no fileRevision. */
export type PhotoRecord = Pick<CatalogPhoto, "id" | "copyOf" | "relPath" | "fileSize" | "rotation"> & { fileRevision?: string };

/** What the controller needs of Safelight (index.tsx wires the real API). */
export interface ControllerHost {
  photo(id: string): PhotoRecord | undefined;
  openPhotoId(): string | null;
  /** Whether Develop is on screen: only then do the open photo's pixels arrive. */
  inDevelop(): boolean;
  openBag(): Bag;
  setBag(patch: Record<string, unknown>): void;
  commit(label: string, detail?: string): Promise<void>;
  /** The open photo's source, about 1024 px on its long edge. */
  sourcePixels(): Pixels | null;
  /** The bag of a photo's saved edit. */
  savedBag(photoId: string): Promise<Bag | null>;
  /** What this extension keeps with a photo, under `key`. */
  photoData(key: string, photoId: string): Promise<Uint8Array | null>;
  /** Keeps `data` with the open photo. */
  putOpenPhotoData(key: string, data: Uint8Array): void;
  /** Sets the mask variant of photo `photoId`, or clears it. */
  setMaskTexture(photoId: string, data: StageTextureData | null): void;
  /** What the masks of the open photo compare now: changes with upstream edits. */
  maskInputKey(): Promise<string | null>;
  /** The open photo as edited up to the masks, small. */
  captureMask(): Promise<FloatPixels | null>;
  network: Pick<NetworkAPI, "fetch">;
}

const placeOf = (photo: PhotoRecord): string => `${photo.copyOf ?? photo.id}|${photo.relPath}|${photo.fileSize}|${photo.rotation ?? 0}`;

/** The revision of a photo whose file is known to hold something else than when
 *  it was imported. One without a dot names contents read again and found as
 *  they were. */
export function contentsChange({ fileRevision }: Pick<PhotoRecord, "fileRevision">): string | undefined {
  return fileRevision?.includes(".") ? fileRevision : undefined;
}

/** What a photo's mask is found in: a file saved again is another source. */
export function sourceKeyOf(photo: PhotoRecord): string {
  const change = contentsChange(photo);
  return change ? `${placeOf(photo)}|${change}` : placeOf(photo);
}

/** What a stroke is marked with: the photo it was painted on, whatever was
 *  saved over its file since. */
export const sourceHashOf = (photo: PhotoRecord): number => hash32(placeOf(photo));

/** What PARAM.found names `photo`'s contents by: 24 bits, which a float holds. */
function foundIn(photo: PhotoRecord): number | undefined {
  const change = contentsChange(photo);
  return change === undefined ? undefined : hash32(change) >>> 8;
}

const TURNS = [0, 90, 180, 270];

/** The mark of the strokes painted while `photo` had the mask kept in `bytes`,
 *  when that isn't sourceHashOf's: its file was another size, or elsewhere.
 *  Null for a mask of the photo turned another way, whose strokes would land in
 *  the wrong place. */
function earlierMark(bytes: Uint8Array | null, photo: PhotoRecord): number | null {
  const kept = keptHashes(bytes);
  if (!kept) return null;
  const turned = TURNS.filter((rotation) => rotation !== (photo.rotation ?? 0)).map((rotation) => ({ ...photo, rotation }));
  if (turned.some((p) => kept.source === hash32(sourceKeyOf(p)) || kept.source === sourceHashOf(p))) return null;
  const mark = kept.strokes || kept.source;
  return mark === sourceHashOf(photo) || mark === hash32(sourceKeyOf(photo)) ? null : mark;
}

export const NO_MASK_YET = "Sky Replacement hasn't found this photo's sky yet: open it in Develop to detect it.";
const MISSING_SKY =
  "This photo's sky ({id}) isn't in your Sky Replacement library on this computer: choose another sky, or add the same image again.";
export const missingSky = (id: string) => new SkyError(MISSING_SKY, { id: id.slice(0, 8) });

const KEPT_IN_MEMORY = 6;
/** The sky image's size for working out its mean colour. */
const MEAN_EDGE = 256;
const SAME = 1e-6;

/** The open photo's detection can't run before its pixels arrive. */
class AwaitingPixels extends Error {
  constructor() {
    super("The photo is still loading.");
  }
}

interface Shown {
  photoId: string;
  sourceKey: string;
  sig: string;
  mask: SkyMask;
}

const sameVec = (a: Vec4 | null, b: readonly number[] | null) => (a === null || b === null ? a === b : a.every((x, i) => Math.abs(x - b[i]) <= SAME));

export class SkyController {
  private readonly bases = new Map<string, SkyMask>();
  private readonly making = new Map<string, Promise<SkyMask | null>>();
  /** Source key → earlierMark of what the photo kept. */
  private readonly earlier = new Map<string, number>();
  /** The pixels Safelight still answers with from before the open photo, or its file, changed. */
  private outdated: Pixels | null = null;
  private readonly kept = new Set<string>();
  private readonly listeners = new Set<() => void>();
  private readonly errorListeners = new Set<(error: unknown) => void>();
  private readonly skyPixels = new Map<string, Promise<Rgba | null>>();
  private capture: { photoId: string; key: string; frame: FloatPixels } | null = null;
  private estimator: SkyEstimator | null = null;
  private shown: Shown | null = null;
  private version = 0;
  private syncing: Promise<void> | null = null;
  private syncAgain = false;
  /** Called at the next sync, for the frames waiting for the open photo's pixels. */
  private waiting: (() => void)[] = [];
  private valuing: Promise<void> | null = null;
  private valueAgain = false;

  constructor(
    private readonly host: ControllerHost,
    private readonly models: ModelStore,
    readonly library: SkyLibrary,
    private readonly makeEstimator: (load: () => Promise<ArrayBuffer>) => SkyEstimator = (loadModel) => new WorkerEstimator({ loadModel }),
  ) {
    library.onChange(() => (this.skyPixels.clear(), this.changed()));
  }

  onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  onError(listener: (error: unknown) => void): () => void {
    this.errorListeners.add(listener);
    return () => this.errorListeners.delete(listener);
  }

  private changed(): void {
    for (const l of this.listeners) l();
  }

  private report(e: unknown): void {
    for (const l of this.errorListeners) l(e);
  }

  /** Another photo opened, or the open one's file was saved again: its pixels
   *  are still to come. */
  sourceChanged(): void {
    this.outdated = this.host.sourcePixels();
  }

  private sourcePixels(): Pixels | null {
    const pixels = this.host.sourcePixels();
    if (pixels === this.outdated) return null;
    this.outdated = null;
    return pixels;
  }

  hasModel(): Promise<boolean> {
    return this.models.hasModel(MODEL.sha256).catch(() => false);
  }

  downloadModel(): Promise<void> {
    return downloadModel(this.host.network, this.models);
  }

  private remember(key: string, mask: SkyMask): void {
    this.bases.delete(key);
    this.bases.set(key, mask);
    while (this.bases.size > KEPT_IN_MEMORY) this.bases.delete(this.bases.keys().next().value as string);
  }

  /** `photo`'s detected mask, before strokes: from memory, kept with the
   *  photo (or its original), or, with `pixels`, detected now. Null for a
   *  photo with none and nothing to detect from. */
  private base(photo: PhotoRecord, pixels: Pixels | null): Promise<SkyMask | null> {
    const key = sourceKeyOf(photo);
    const held = this.bases.get(key);
    if (held) {
      this.remember(key, held);
      return Promise.resolve(held);
    }
    const running = this.making.get(key);
    // One without pixels only looks for a kept mask.
    if (running) return pixels ? running.then((mask) => mask ?? this.base(photo, pixels)) : running;
    const made = this.make(photo, pixels);
    this.making.set(key, made);
    made.then(
      (mask) => {
        this.making.delete(key);
        if (mask) this.remember(key, mask);
      },
      () => this.making.delete(key),
    );
    return made;
  }

  private async make(photo: PhotoRecord, pixels: Pixels | null): Promise<SkyMask | null> {
    const sourceKey = sourceKeyOf(photo);
    for (const id of photo.copyOf ? [photo.id, photo.copyOf] : [photo.id]) {
      const bytes = await this.host.photoData(MASK_DATA_KEY, id).catch(() => null);
      const mark = earlierMark(bytes, photo);
      if (mark !== null && !this.earlier.has(sourceKey)) this.earlier.set(sourceKey, mark);
      const kept = decodeMask(bytes, sourceKey);
      if (kept) {
        if (id === photo.id) this.kept.add(`${photo.id}|${sourceKey}`);
        return kept;
      }
    }
    if (!pixels) return null;
    if (!(await this.hasModel())) throw new SkyError("Sky Replacement's sky model isn't downloaded yet: choose Detect sky in its panel.");
    this.estimator ??= this.makeEstimator(() => loadModel(this.models));
    return this.estimator.estimate(pixels);
  }

  /** What strokes painted on `photo` now are marked with. */
  private markOf(photo: PhotoRecord): number {
    return this.earlier.get(sourceKeyOf(photo)) ?? sourceHashOf(photo);
  }

  /** Whether `stroke` was painted on `photo` (a virtual copy shares its
   *  original's source), or isn't marked at all. One pasted from another photo
   *  isn't its own: it was painted on another picture. */
  private owns(photo: PhotoRecord, { src }: MaskStroke): boolean {
    return src === undefined || src === sourceHashOf(photo) || src === this.earlier.get(sourceKeyOf(photo));
  }

  private strokesOf(bag: Bag | null | undefined, photo: PhotoRecord): MaskStroke[] {
    return readStrokes(bag?.[PARAM.strokes]).filter((s) => this.owns(photo, s));
  }

  /** The mask on screen, unless it was found in what the file held before. */
  private shownFor(photo: PhotoRecord): SkyMask | null {
    return this.shown?.photoId === photo.id && this.shown.sourceKey === sourceKeyOf(photo) ? this.shown.mask : null;
  }

  /** Whether a photo's edit puts a sky on it. */
  private wantsSky(bag: Bag | null): boolean {
    return skyOf(bag) !== null && readParams(bag ?? {}).amount >= 0.5;
  }

  /** The mask texture for photo `photoId`'s variant, for core's provider. */
  readonly provideMask = async (photoId: string, signal: AbortSignal): Promise<StageTextureData | null> => {
    const photo = this.host.photo(photoId);
    if (!photo) return null;
    const open = photoId === this.host.openPhotoId();
    const bag = open ? this.host.openBag() : await this.host.savedBag(photoId);
    // A frame that measures or exports the open photo waits for a detection
    // under way, rather than being refused.
    if (open && !this.shownFor(photo)) await this.syncing;
    const shown = open ? this.shownFor(photo) : null;
    if (shown) return maskTexture(shown, this.version);
    const base = await (open && this.wantsSky(bag) ? this.openBase(photo, signal) : this.base(photo, null));
    if (signal.aborted) return null;
    if (!base) {
      // A sky pasted onto a photo whose own sky isn't found is refused, never
      // drawn unchanged.
      if (this.wantsSky(bag)) throw new SkyError(NO_MASK_YET);
      return null;
    }
    return maskTexture(applyStrokes(base, this.strokesOf(bag, photo)), 1);
  };

  /** The mask of an open photo given a sky, for a frame of core's: it waits for
   *  the photo's pixels where they are still to come, rather than be refused. */
  private async openBase(photo: PhotoRecord, signal: AbortSignal): Promise<SkyMask | null> {
    for (;;) {
      const now = this.host.photo(photo.id) ?? photo;
      const awaited = (await this.hasModel()) && this.host.openPhotoId() === photo.id && this.host.inDevelop();
      const pixels = awaited ? this.sourcePixels() : null;
      const base = await this.base(now, pixels);
      if (base || pixels || !awaited || signal.aborted) return base;
      if (this.sourcePixels()) continue;
      await new Promise<void>((resolve) => {
        this.waiting.push(resolve);
        signal.addEventListener("abort", () => resolve(), { once: true });
      });
    }
  }

  private skyAt(id: string, maxEdge?: number): Promise<Rgba | null> {
    const key = `${id}|${maxEdge ?? "full"}`;
    let held = this.skyPixels.get(key);
    if (!held) {
      held = this.library.pixels(id, maxEdge).catch(() => null);
      this.skyPixels.set(key, held);
      if (maxEdge === undefined) held.finally(() => this.skyPixels.delete(key));
    }
    return held;
  }

  /** The sky texture for library id `id`, for core's provider. */
  readonly provideSky = async (id: string, signal: AbortSignal): Promise<StageTextureData | null> => {
    const px = await this.skyAt(id);
    if (signal.aborted) return null;
    if (!px) throw missingSky(id);
    return skyTexture(px);
  };

  /** Sets the open photo's mask texture from its edit, when that changed:
   *  call it on every change of the open photo or its edit. One sync runs at
   *  a time; changes meanwhile run one more. */
  syncOpen(): Promise<void> {
    this.syncAgain = true;
    if (this.syncing) return this.syncing;
    this.syncing = (async () => {
      while (this.syncAgain) {
        this.syncAgain = false;
        try {
          await this.syncOnce();
        } catch (e) {
          if (!(e instanceof AwaitingPixels)) this.report(e);
        }
      }
      this.syncing = null;
    })();
    return this.syncing;
  }

  private clearShown(): void {
    if (!this.shown) return;
    this.host.setMaskTexture(this.shown.photoId, null);
    this.shown = null;
    this.changed();
  }

  private async syncOnce(): Promise<void> {
    for (const go of this.waiting.splice(0)) go();
    const id = this.host.openPhotoId();
    const photo = id ? this.host.photo(id) : undefined;
    if (!photo || !this.shownFor(photo)) this.clearShown();
    if (!photo) return;
    const bag = this.host.openBag();
    // A photo given a sky (a paste) whose own sky isn't found yet has it
    // detected on opening, when the model is here: the person chose a sky.
    const detect = this.wantsSky(bag) && (await this.hasModel());
    const pixels = detect ? this.sourcePixels() : null;
    const base = await this.base(photo, pixels);
    if (this.host.openPhotoId() !== photo.id) return;
    if (!base && detect && !pixels) throw new AwaitingPixels();
    if (!base) {
      this.clearShown();
      return;
    }
    const strokes = this.strokesOf(bag, photo);
    const sourceKey = sourceKeyOf(photo);
    const sig = `${sourceKey}|${JSON.stringify(strokes)}`;
    this.keep(photo, base);
    if (this.shown?.sig === sig && this.shown.photoId === photo.id) return;
    const mask = applyStrokes(base, strokes);
    this.shown = { photoId: photo.id, sourceKey, sig, mask };
    this.host.setMaskTexture(photo.id, maskTexture(mask, ++this.version));
    this.changed();
  }

  /** Keeps a detected mask with the photo, once. */
  private keep(photo: PhotoRecord, base: SkyMask): void {
    const sourceKey = sourceKeyOf(photo);
    const key = `${photo.id}|${sourceKey}`;
    if (this.kept.has(key)) return;
    this.host.putOpenPhotoData(MASK_DATA_KEY, encodeMask(base, sourceKey, this.markOf(photo)));
    this.kept.add(key);
  }

  private openPhoto(): PhotoRecord {
    const id = this.host.openPhotoId();
    const photo = id ? this.host.photo(id) : undefined;
    if (!photo) throw new SkyError("Open a photo in Develop first.");
    return photo;
  }

  /** Detects the open photo's sky and water, keeps them with the photo and
   *  shows them. */
  async detectOpen(): Promise<void> {
    await this.detect(this.openPhoto());
    await this.refreshValues();
  }

  private async detect(photo: PhotoRecord): Promise<void> {
    const pixels = this.sourcePixels();
    if (!pixels) throw new SkyError("The photo is still loading: try again in a moment.");
    await this.base(photo, pixels);
    await this.syncOpen();
  }

  /** The open photo's own strokes in `bag`, for the panel. */
  ownStrokes(bag: Bag): MaskStroke[] {
    const id = this.host.openPhotoId();
    const photo = id ? this.host.photo(id) : undefined;
    return photo ? this.strokesOf(bag, photo) : [];
  }

  /** The open photo's mask as drawn (strokes laid over), once known. */
  openMask(): SkyMask | null {
    return this.shown && this.shown.photoId === this.host.openPhotoId() ? this.shown.mask : null;
  }

  /** Gives the open photo the sky `id`, detecting its sky first when it has
   *  none, as one undo step. A photo without a sky yet starts at full Amount. */
  async chooseSky(id: string, label: string): Promise<void> {
    const photo = this.openPhoto();
    if (!this.openMask()) await this.detect(photo);
    if (this.host.openPhotoId() !== photo.id) return;
    const patch: Record<string, unknown> = { [PARAM.sky]: id };
    if (readParams(this.host.openBag()).amount < 0.5) patch[PARAM.amount] = START_AMOUNT;
    this.host.setBag(patch);
    await this.host.commit(label, PARAM.amount in patch ? `New sky · Amount ${START_AMOUNT}` : "New sky");
    await this.refreshValues();
  }

  /** Takes the sky off the open photo, keeping its sliders and strokes. */
  async removeSky(): Promise<void> {
    this.openPhoto();
    this.host.setBag({ [PARAM.sky]: undefined, [PARAM.amount]: undefined });
    await this.host.commit("Sky Replacement: no sky", "Sky removed · Amount 0");
  }

  /** Writes the open photo's strokes; ends the undo step when `commit` is given. */
  async paint(strokes: MaskStroke[], commit?: string): Promise<void> {
    const photo = this.openPhoto();
    const src = this.markOf(photo);
    // Without a mask, what the photo kept may not be read yet, and its strokes
    // from before its file changed can't be told from pasted ones.
    const known = this.openMask() !== null;
    const own = strokes.flatMap((s) => (this.owns(photo, s) ? [{ ...s, src }] : known ? [] : [s]));
    this.host.setBag({ [PARAM.strokes]: own.length > 0 ? own : undefined });
    await this.syncOpen();
    if (commit) {
      await this.host.commit(commit);
      await this.refreshValues();
    }
  }

  /** Works out the open photo's computed values and stores those that
   *  changed. Call it after each commit; one runs at a time. */
  refreshValues(): Promise<void> {
    this.valueAgain = true;
    if (this.valuing) return this.valuing;
    this.valuing = (async () => {
      while (this.valueAgain) {
        this.valueAgain = false;
        try {
          await this.syncOpen();
          await this.valuesOnce();
        } catch (e) {
          this.report(e);
        }
      }
      this.valuing = null;
    })();
    return this.valuing;
  }

  private async oldSkyOf(photoId: string, mask: SkyMask): Promise<number[] | null> {
    const key = (await this.host.maskInputKey()) ?? "";
    if (this.capture?.photoId !== photoId || this.capture.key !== key) {
      const frame = await this.host.captureMask();
      if (!frame || this.host.openPhotoId() !== photoId) return null;
      this.capture = { photoId, key, frame };
    }
    const mean = oldSkyMean(this.capture.frame, mask);
    return mean ? [...mean, 1] : null;
  }

  private async valuesOnce(): Promise<void> {
    const photoId = this.host.openPhotoId();
    const photo = photoId ? this.host.photo(photoId) : undefined;
    const mask = this.openMask();
    if (!photoId || !photo || !mask) return;
    const bag = this.host.openBag();
    const horizon = horizonOf(mask);
    const aspect = mask.width / mask.height;
    const geo = horizon === null ? null : [aspect, horizon, waterlineOf(mask, horizon), 1];
    const id = skyOf(bag);
    const p = readParams(bag);
    let newSky: number[] | null = null;
    if (id && horizon !== null) {
      const px = await this.skyAt(id, MEAN_EDGE);
      const full = await this.library.get(id);
      const mean = px && full ? newSkyMean(px, mask, { aspect, horizon, skyAspect: full.width / full.height, scale: p.scale, posX: p.posX, posY: p.posY, flip: p.flip > 0.5 }) : null;
      newSky = mean ? [...mean, 1] : null;
    }
    const oldSky = await this.oldSkyOf(photoId, mask);
    if (this.host.openPhotoId() !== photoId) return;
    const now = this.host.openBag();
    const patch: Record<string, unknown> = {};
    const put = (key: "geo" | "oldSky" | "newSky", v: number[] | null) => {
      if (!sameVec(readVec4(now, key), v)) patch[PARAM[key]] = v ?? undefined;
    };
    put("geo", geo);
    put("oldSky", oldSky);
    put("newSky", newSky);
    if (now[PARAM.found] !== foundIn(photo)) patch[PARAM.found] = foundIn(photo);
    if (Object.keys(patch).length === 0) return;
    this.host.setBag(patch);
    await this.host.commit("Sky Replacement: sky colours");
  }

  dispose(): void {
    if (this.shown) this.host.setMaskTexture(this.shown.photoId, null);
    this.estimator?.dispose();
    this.estimator = null;
    this.listeners.clear();
    this.errorListeners.clear();
    this.bases.clear();
    this.skyPixels.clear();
    this.capture = null;
    this.waiting = [];
    this.shown = null;
  }
}
