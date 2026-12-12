// Sky Replacement, a Safelight extension (GPL-3.0-or-later).
// What the panel and the on-image brush do, over the controller and the app.

import type { SkyController } from "./controller";
import { SkyError, say } from "./message";
import { PARAM } from "./params";
import { api } from "./rt";
import type { CanvasTool } from "./safelight";
import type { MaskStroke } from "./seg/strokes";
import { TOOL_LABELS, ui, type Tool, type UiState } from "./store";

let current: SkyController | null = null;
let overlay: CanvasTool["overlay"] | null = null;

export function attach(controller: SkyController, toolOverlay: CanvasTool["overlay"]): void {
  current = controller;
  overlay = toolOverlay;
}

export function detach(): void {
  current = null;
  overlay = null;
}

export function controller(): SkyController {
  if (!current) throw new SkyError("Sky Replacement isn't running.");
  return current;
}

/** The controller, or null once the extension has stopped (a panel can draw
 *  once more before the host takes it away). */
export function runningController(): SkyController | null {
  return current;
}

/** What went wrong, in the language in use now. */
const message = (e: unknown) => say(e, api.i18n.t);

/** Runs `job` as the panel's one busy task, reporting what goes wrong. */
async function run(busy: NonNullable<UiState["busy"]>, job: () => Promise<void>): Promise<void> {
  const state = ui();
  if (state.getState().busy) return;
  state.setState({ error: null, busy });
  try {
    await job();
  } catch (e) {
    state.setState({ error: message(e) });
  } finally {
    state.setState({ busy: null });
  }
}

export async function checkModel(): Promise<void> {
  ui().setState({ hasModel: await controller().hasModel() });
}

/** Downloads the model when it isn't kept yet: the person's click is their consent. */
async function ensureModel(): Promise<void> {
  if (await controller().hasModel()) return;
  ui().setState({ busy: "download" });
  await controller().downloadModel();
  ui().setState({ hasModel: true, busy: "detect" });
}

export function detect(): Promise<void> {
  return run("detect", async () => {
    await ensureModel();
    await controller().detectOpen();
  });
}

export function chooseSky(id: string, name: string): Promise<void> {
  return run("detect", async () => {
    if (!controller().openMask()) await ensureModel();
    await controller().chooseSky(id, `Sky Replacement: ${name}`);
  });
}

export function removeSky(): Promise<void> {
  return run("detect", () => controller().removeSky());
}

export function addSkies(files: readonly File[]): Promise<void> {
  return run("import", async () => {
    const failed: string[] = [];
    for (const file of files) {
      try {
        await controller().library.add(file);
      } catch (e) {
        failed.push(message(e));
      }
    }
    if (failed.length > 0) throw new Error(failed.join(" "));
  });
}

// The brush's settings by the official brush's names. It has no flow.
const BRUSH_KEYS = { size: "brushSize", feather: "brushFeather", opacity: "brushAmount" } as const;

function brushAction(action: string, run: boolean): boolean {
  const s = ui().getState();
  if (s.tool === "none") return false;
  const step = api.develop.brush.step(action, { size: s.brushSize, feather: s.brushFeather, opacity: s.brushAmount });
  const key = step && step.key !== "flow" ? BRUSH_KEYS[step.key] : null;
  if (!step || !key) return false;
  if (run) ui().setState({ [key]: step.value });
  return true;
}

/** Holds the canvas with `tool`, or lets it go. */
export function setTool(tool: Tool): void {
  ui().setState({ tool });
  if (tool === "none" || !overlay) {
    api.develop.setCanvasTool(null);
    return;
  }
  api.develop.setCanvasTool({
    overlay,
    zoomable: true,
    onEscape: () => ui().setState({ tool: "none" }),
    onAction: (action) => brushAction(action, true),
    wants: (action) => brushAction(action, false),
  });
}

export function setShowMask(on: boolean): void {
  ui().setState({ showMask: on });
  api.develop.setViewValues(on ? { [PARAM.view]: 1 } : null);
}

/** The stroke a press with `tool` starts. */
export function strokeFor(tool: Exclude<Tool, "none">, dab: number[]): MaskStroke {
  const s = ui().getState();
  return {
    target: tool === "addSky" || tool === "removeSky" ? "sky" : "water",
    dir: tool === "addSky" || tool === "addWater" ? 1 : -1,
    amount: s.brushAmount,
    feather: s.brushFeather,
    dabs: dab,
  };
}

export const strokeLabel = (tool: Exclude<Tool, "none">) => `Sky Replacement: ${TOOL_LABELS[tool]}`;

/** Shows `strokes` while a stroke is painted. */
export function paintLive(strokes: MaskStroke[]): void {
  void controller()
    .paint(strokes)
    .catch((e) => ui().setState({ error: message(e) }));
}

/** Ends a stroke: its strokes become one undo step. */
export async function paintDone(strokes: MaskStroke[], label: string): Promise<void> {
  try {
    await controller().paint(strokes, label);
  } catch (e) {
    ui().setState({ error: message(e) });
  }
}

/** The open photo's strokes. */
export function openStrokes(): unknown {
  return api.stores.useDevelopStore.getState().paramBag[PARAM.strokes];
}
