// Sky Replacement, a Safelight extension (GPL-3.0-or-later).
//
// Swaps the sky for one from the person's library: each photo's sky and
// water are found once (PP-MobileSeg, run in the window on WebAssembly),
// fixed by hand where needed, and handed to a GPU stage that places the new
// sky on the horizon, carries it into reflections and relights the rest of
// the scene. Registers the stage (stage.ts), the mask and sky providers
// (controller.ts) and the Develop panel.

import { attach, checkModel, detach, setShowMask, setTool } from "./actions";
import { SkyController, contentsChange, type ControllerHost, type PhotoRecord } from "./controller";
import { windowCodec } from "./library/codec";
import { SkyLibrary, type SkyRecord } from "./library/library";
import { SkyError, say } from "./message";
import { SkyOverlay } from "./Overlay";
import { SkyPanel } from "./Panel";
import { EXT_ID, MASK_TEXTURE, PARAM, SKY_TEXTURE, STAGE_ID, clearedPatch } from "./params";
import { api, initRuntime } from "./rt";
import type { DevelopState, SafelightAPI, StageTextureData } from "./safelight";
import { MODELS, SKIES, indexedDbStore, memoryStore, modelStore, type KeyValueStore } from "./seg/store";
import { skyStage } from "./stage";
import { resetUi, ui } from "./store";

export const PANEL_ID = `${EXT_ID}.panel`;

/** The edge of the "mask" capture the old sky's colour is read from. */
const CAPTURE_EDGE = 512;

let running: SkyController | null = null;
let stopWatching: (() => void)[] = [];

export function hostFor(host: SafelightAPI): ControllerHost {
  const dev = () => host.stores.useDevelopStore.getState();
  return {
    photo: (id) => host.stores.useCatalogStore.getState().photos.find((p) => p.id === id),
    openPhotoId: () => dev().photoId,
    inDevelop: () => host.stores.useUIStore.getState().activeModule === "develop",
    openBag: () => dev().paramBag,
    setBag: (patch) => dev().setDynParams(patch),
    commit: (label, detail) => dev().commitEdit(label, { detail }),
    sourcePixels: () => host.develop.sourcePixels(),
    savedBag: async (id) => {
      const edit = await host.catalog.getEditState(id);
      return edit ? (edit.stack[edit.currentIndex]?.paramBag ?? {}) : null;
    },
    photoData: (key, id) => host.develop.getPhotoData(key, id),
    putOpenPhotoData: (key, data) => host.develop.putPhotoData(key, data),
    setMaskTexture: (id, data) => host.setStageTexture(STAGE_ID, MASK_TEXTURE, data, id),
    maskInputKey: () => host.develop.maskInputKey(),
    captureMask: async () => {
      const frame = await host.develop.captureFloatFrame(dev().params, { point: "mask", maxEdge: CAPTURE_EDGE });
      return frame ? { data: frame.data, width: frame.width, height: frame.height } : null;
    },
    network: host.network,
  };
}

/** `provide`, whose refusal Safelight shows (an export's note) in the language in use. */
const worded =
  <A extends unknown[]>(provide: (...args: A) => Promise<StageTextureData | null>) =>
  async (...args: A): Promise<StageTextureData | null> => {
    try {
      return await provide(...args);
    } catch (e) {
      throw e instanceof SkyError ? new Error(say(e, api.i18n.t)) : e;
    }
  };

function stores(): { models: KeyValueStore<ArrayBuffer>; skies: KeyValueStore<SkyRecord> } {
  if (typeof indexedDB === "undefined") return { models: memoryStore(), skies: memoryStore() };
  return { models: indexedDbStore(MODELS), skies: indexedDbStore(SKIES) };
}

/** The photos of `photos` whose file came to hold something else since `before`,
 *  the catalogue as it was just now. */
function savedAgain(photos: readonly PhotoRecord[], before: readonly PhotoRecord[]): PhotoRecord[] {
  return photos.filter((p, i) => {
    const was = before[i];
    return p !== was && p.id === was?.id && contentsChange(p) !== contentsChange(was);
  });
}

function reset(): void {
  const dev = api.stores.useDevelopStore.getState();
  dev.setDynParams(clearedPatch());
  void dev.commitEdit("Sky Replacement reset", { detail: "Sky, sliders and strokes cleared" });
}

/** Whether stages can read slPlaceUv, which came in Safelight 3.3.1. Nothing
 *  names a shader's variables, so this looks for a call that came with it. */
const tellsPlaces = (api: SafelightAPI): boolean => "registerLibraryGrouping" in api;

export function activate(host: SafelightAPI): void {
  initRuntime(host);
  running?.dispose();
  const kept = stores();
  const library = new SkyLibrary(kept.skies, windowCodec);
  running = new SkyController(hostFor(host), modelStore(kept.models), library);
  attach(running, SkyOverlay);
  host.registerProcessingStage(skyStage(tellsPlaces(host)));
  host.setStageTextureProvider(STAGE_ID, MASK_TEXTURE, worded(running.provideMask));
  host.setStageTextureProvider(STAGE_ID, SKY_TEXTURE, worded(running.provideSky));
  host.registerPanel({
    id: PANEL_ID,
    title: "Sky Replacement",
    component: SkyPanel,
    defaultDock: { module: "develop", direction: "right", width: 280 },
    modules: ["develop"],
    onReset: reset,
  });
  void checkModel().catch(() => undefined);
  for (const stop of stopWatching) stop();
  const c = running;
  const sync = () => void c.syncOpen();
  const values = () => void c.refreshValues();
  // Core holds the masks it was given for photos until let go of.
  const forget = (id: string) => host.dropStageTextureVariants(STAGE_ID, MASK_TEXTURE, id);
  const openId = () => host.stores.useDevelopStore.getState().photoId;
  const committed = (s: DevelopState, prev: DevelopState) => s.history !== prev.history || s.historyIndex !== prev.historyIndex;
  stopWatching = [
    host.stores.useDevelopStore.subscribe((s, prev) => {
      if (s.photoId !== prev.photoId) {
        c.sourceChanged();
        return values();
      }
      if (s.paramBag[PARAM.strokes] !== prev.paramBag[PARAM.strokes] || s.paramBag[PARAM.sky] !== prev.paramBag[PARAM.sky]) sync();
      if (committed(s, prev)) values();
    }),
    host.develop.onSourcePixels(() => {
      sync();
      values();
    }),
    // A photo whose edit changed outside Develop (Paste Settings, Sync) is
    // asked for again.
    host.events.onBroadcast((m) => {
      const id = m.type === "edit-update" ? m.payload.photoId : null;
      if (id && id !== openId()) forget(id);
    }),
    host.stores.useCatalogStore.subscribe((s, prev) => {
      if (s.photos === prev.photos) return;
      for (const { id } of savedAgain(s.photos, prev.photos)) {
        if (id !== openId()) forget(id);
        else {
          c.sourceChanged();
          sync();
        }
      }
    }),
    // A frame waiting for the open photo's pixels waits no longer once Develop is left.
    host.stores.useUIStore.subscribe((s, prev) => s.activeModule !== prev.activeModule && sync()),
    // A sky removed from the library (or added again) is read anew.
    library.onChange(() => host.dropStageTextureVariants(STAGE_ID, SKY_TEXTURE)),
    c.onError((error) => ui().setState({ error: say(error, api.i18n.t) })),
  ];
  values();
}

/** The host sweeps the stage, its providers and the panel after every deactivate. */
export function deactivate(): void {
  for (const stop of stopWatching) stop();
  stopWatching = [];
  setTool("none");
  setShowMask(false);
  running?.dispose();
  running = null;
  detach();
  resetUi();
}
