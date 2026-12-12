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
// edit, so exports and thumbnails draw them as Develop did.

import { horizonOf, waterlineOf } from "./placement";
import type { Rgba, SkyLibrary } from "./library/library";
import { skyTexture } from "./library/texture";
import { newSkyMean, oldSkyMean, type FloatPixels } from "./means";
import { SkyError } from "./message";
import { PARAM, START_AMOUNT, readParams, readVec4, skyOf, type Bag, type Vec4 } from "./params";
import { WorkerEstimator, type Pixels, type SkyEstimator } from "./seg/estimator";
import { MASK_DATA_KEY, decodeMask, encodeMask, hash32, maskTexture, type SkyMask } from "./seg/mask";
import { MODEL, downloadModel, loadModel } from "./seg/model-file";
import type { ModelStore } from "./seg/store";
import { applyStrokes, readStrokes, type MaskStroke } from "./seg/strokes";
import type { CatalogPhoto, NetworkAPI, StageTextureData } from "./safelight";

export type PhotoRecord = Pick<CatalogPhoto, "id" | "copyOf" | "relPath" | "fileSize" | "rotation">;

/** What the controller needs of Safelight (index.tsx wires the real API). */
export interface ControllerHost {
  photo(id: string): PhotoRecord | undefined;
  openPhotoId(): string | null;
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

export function sourceKeyOf(photo: PhotoRecord): string {
  return `${photo.copyOf ?? photo.id}|${photo.relPath}|${photo.fileSize}|${photo.rotation ?? 0}`;
}

/** What a stroke is marked with: the source of the photo it was painted on. */
export const sourceHashOf = (photo: PhotoRecord): number => hash32(sourceKeyOf(photo));

/** The strokes in `bag` painted on `photo` (a virtual copy shares its
 *  original's source), or not marked at all. Strokes pasted from another
 *  photo are left out: they were painted on another picture. */
export function strokesOf(bag: Bag | null | undefined, photo: PhotoRecord): MaskStroke[] {
  const src = sourceHashOf(photo);
  return readStrokes(bag?.[PARAM.strokes]).filter((s) => s.src === undefined || s.src === src);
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
  sig: string;
  mask: SkyMask;
}

const sameVec = (a: Vec4 | null, b: readonly number[] | null) => (a === null || b === null ? a === b : a.every((x, i) => Math.abs(x - b[i]) <= SAME));

export class SkyController {
  private readonly bases = new Map<string, SkyMask>();
  private readonly making = new Map<string, Promise<SkyMask | null>>();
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
    if (running) return running;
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
      const kept = decodeMask(await this.host.photoData(MASK_DATA_KEY, id).catch(() => null), sourceKey);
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
    if (open && this.shown?.photoId === photoId) return maskTexture(this.shown.mask, this.version);
    const base = await this.base(photo, null);
    if (signal.aborted) return null;
    if (!base) {
      // A sky pasted onto a photo whose own sky isn't found is refused, never
      // drawn unchanged.
      if (this.wantsSky(bag)) throw new SkyError(NO_MASK_YET);
      return null;
    }
    return maskTexture(applyStrokes(base, strokesOf(bag, photo)), 1);
  };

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
    const id = this.host.openPhotoId();
    if (this.shown && this.shown.photoId !== id) this.clearShown();
    const photo = id ? this.host.photo(id) : undefined;
    if (!photo) return;
    const bag = this.host.openBag();
    // A photo given a sky (a paste) whose own sky isn't found yet has it
    // detected on opening, when the model is here: the person chose a sky.
    const detect = this.wantsSky(bag) && (await this.hasModel());
    const pixels = detect ? this.host.sourcePixels() : null;
    if (detect && !pixels && !this.bases.has(sourceKeyOf(photo))) throw new AwaitingPixels();
    const base = await this.base(photo, pixels);
    if (this.host.openPhotoId() !== photo.id) return;
    if (!base) {
      this.clearShown();
      return;
    }
    const strokes = strokesOf(bag, photo);
    const sig = `${sourceKeyOf(photo)}|${JSON.stringify(strokes)}`;
    this.keep(photo, base);
    if (this.shown?.sig === sig && this.shown.photoId === photo.id) return;
    const mask = applyStrokes(base, strokes);
    this.shown = { photoId: photo.id, sig, mask };
    this.host.setMaskTexture(photo.id, maskTexture(mask, ++this.version));
    this.changed();
  }

  /** Keeps a detected mask with the photo, once. */
  private keep(photo: PhotoRecord, base: SkyMask): void {
    const sourceKey = sourceKeyOf(photo);
    const key = `${photo.id}|${sourceKey}`;
    if (this.kept.has(key)) return;
    this.host.putOpenPhotoData(MASK_DATA_KEY, encodeMask(base, sourceKey));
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
    const pixels = this.host.sourcePixels();
    if (!pixels) throw new SkyError("The photo is still loading: try again in a moment.");
    await this.base(photo, pixels);
    await this.syncOpen();
  }

  /** The open photo's own strokes in `bag`, for the panel. */
  ownStrokes(bag: Bag): MaskStroke[] {
    const id = this.host.openPhotoId();
    const photo = id ? this.host.photo(id) : undefined;
    return photo ? strokesOf(bag, photo) : [];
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
    const src = sourceHashOf(photo);
    const own = strokes.filter((s) => s.src === undefined || s.src === src).map((s) => (s.src === undefined ? { ...s, src } : s));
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
    const mask = this.openMask();
    if (!photoId || !mask) return;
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
    this.shown = null;
  }
}
