// Sky Replacement, a Safelight extension (GPL-3.0-or-later).
// The panel's own state, not the photo's: what is running, the brush held
// and its settings.

import type { StoreApi, UseBoundStore } from "zustand";
import { api } from "./rt";

/** The mask brushes. */
export type Tool = "none" | "addSky" | "removeSky" | "addWater" | "removeWater";

export interface UiState {
  busy: "download" | "detect" | "import" | null;
  error: string | null;
  /** Whether the sky model is downloaded; null until known. */
  hasModel: boolean | null;
  tool: Tool;
  /** Brush radius, as a share of the photo's height (core's brush dabs). */
  brushSize: number;
  brushFeather: number;
  /** How far one stroke moves the mask: the brush's opacity. */
  brushAmount: number;
  /** A size or feather slider is being dragged: the ring shows at the centre. */
  brushPreview: boolean;
  showMask: boolean;
}

const initialUi = (): UiState => ({
  busy: null,
  error: null,
  hasModel: null,
  tool: "none",
  brushSize: api.develop.brush.defaults.size,
  brushFeather: api.develop.brush.defaults.feather,
  brushAmount: 1,
  brushPreview: false,
  showMask: false,
});

let made: UseBoundStore<StoreApi<UiState>> | null = null;

export function ui(): UseBoundStore<StoreApi<UiState>> {
  made ??= api.stores.create<UiState>()(initialUi);
  return made;
}

/** Forget the store (the extension stopped; the next start makes a fresh one). */
export function resetUi(): void {
  made = null;
}

export function busyText(busy: UiState["busy"]): string | null {
  switch (busy) {
    case "download":
      return "Downloading the sky model";
    case "detect":
      return "Finding the sky";
    case "import":
      return "Adding skies";
    default:
      return null;
  }
}

export const TOOL_LABELS: Record<Exclude<Tool, "none">, string> = {
  addSky: "Add sky",
  removeSky: "Remove sky",
  addWater: "Add water",
  removeWater: "Remove water",
};
