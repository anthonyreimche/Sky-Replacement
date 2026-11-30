import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import * as React from "react";
import { afterEach, describe, expect, it } from "vitest";
import { PANEL_ID, activate, deactivate } from "../src/index";
import { TIPS } from "../src/Panel";
import { MASK_TEXTURE, PARAM, SKY_TEXTURE, STAGE_ID } from "../src/params";
import { ui } from "../src/store";
import { PHOTO_ID, fakeApi, type Rig } from "./support/fake-api";

function start(initial: Record<string, unknown> = {}): Rig {
  const rig = fakeApi(initial);
  activate(rig.api);
  return rig;
}

function show(rig: Rig) {
  const panel = rig.panels.find((p) => p.id === PANEL_ID);
  if (!panel) throw new Error("no panel");
  return render(React.createElement(panel.component));
}

const SKY = "a".repeat(32);
const WITH_SKY = { [PARAM.sky]: SKY, [PARAM.amount]: 100 };

afterEach(() => {
  cleanup();
  deactivate();
});

describe("activation", () => {
  it("registers the stage, the mask and sky providers and the panel", () => {
    const rig = start();
    expect(rig.stages.map((s) => s.id)).toEqual([STAGE_ID]);
    expect(rig.providers.has(`${STAGE_ID}.${MASK_TEXTURE}`)).toBe(true);
    expect(rig.providers.has(`${STAGE_ID}.${SKY_TEXTURE}`)).toBe(true);
    expect(rig.panels.map((p) => p.title)).toEqual(["Sky Replacement"]);
  });

  it("lets go of what core holds for a photo whose edit changed elsewhere, not the open one's", () => {
    const rig = start();
    act(() => rig.broadcast({ type: "edit-update", payload: { photoId: "7d1f0000-1111-4222-8333-944455556666" } }));
    act(() => rig.broadcast({ type: "edit-update", payload: { photoId: PHOTO_ID } }));
    expect(rig.dropped).toEqual([`${STAGE_ID}.${MASK_TEXTURE}#7d1f0000-1111-4222-8333-944455556666`]);
  });
});

describe("a photo without a sky", () => {
  it("offers Detect sky and the library, with tooltips and no hint text", async () => {
    const rig = start();
    show(rig);
    const detect = screen.getByText("Detect sky");
    expect(detect.getAttribute("title")).toBe(TIPS.detect);
    expect(screen.getByText("Add skies…").getAttribute("title")).toBe(TIPS.add);
    expect(screen.getByRole("listbox", { name: "Skies" })).toBeTruthy();
    expect(screen.queryByText("Relight")).toBeNull();
    expect(rig.sliders(document.body)).toEqual([]);
  });

  it("says why Detect sky couldn't run", async () => {
    const rig = start();
    show(rig);
    fireEvent.click(screen.getByText("Detect sky"));
    // The fake network hands back one byte, which isn't the model.
    await waitFor(() => expect(ui().getState().error).toMatch(/isn't the expected file/));
    expect(await screen.findByText(/isn't the expected file/)).toBeTruthy();
  });
});

describe("a photo with a sky", () => {
  it("shows the sky's place and look, the edge, the relight and the reflection, each slider committing its own step", () => {
    const rig = start(WITH_SKY);
    show(rig);
    const labels = rig.sliders(document.body).map((s) => s.label);
    expect(labels).toEqual([
      "Amount",
      "Sky exposure",
      "Scale",
      "Horizontal",
      "Vertical",
      "Edge",
      "Feather",
      "Horizon blend",
      "Relight brightness",
      "Relight colour",
      "Reflection",
      "Ripple blur",
    ]);
    const exposure = rig.sliders(document.body)[1];
    act(() => exposure.onChange(1.5));
    exposure.onCommit?.();
    expect(rig.params()[PARAM.exposure]).toBe(1.5);
    expect(rig.commits).toContain("Sky Replacement: Sky exposure");
  });

  it("offers Detect sky while the photo's own sky isn't found (a sky pasted from another photo)", () => {
    show(start(WITH_SKY));
    expect(screen.getByText("Detect sky").getAttribute("title")).toBe(TIPS.detect);
  });

  it("offers Clear only for the photo's own strokes, not ones pasted from another photo", () => {
    const foreign = [{ target: "sky", dir: 1, amount: 1, feather: 0, dabs: [0.5, 0.5, 0.1], src: 12345 }];
    show(start({ ...WITH_SKY, [PARAM.strokes]: foreign }));
    expect(screen.queryByText("Clear")).toBeNull();
  });

  it("notes a sky this computer's library doesn't hold", async () => {
    show(start(WITH_SKY));
    expect(await screen.findByText("This photo's sky isn't in your library on this computer.")).toBeTruthy();
  });

  it("takes the sky off with No sky", async () => {
    const rig = start(WITH_SKY);
    show(rig);
    fireEvent.click(screen.getByText("No sky"));
    await waitFor(() => expect(rig.params()[PARAM.sky]).toBeUndefined());
    expect(rig.commits).toContain("Sky Replacement: no sky");
  });

  it("flips the sky as one step", () => {
    const rig = start(WITH_SKY);
    show(rig);
    fireEvent.click(screen.getByRole("checkbox", { name: /Flip/ }));
    expect(rig.params()[PARAM.flip]).toBe(1);
    expect(rig.commits).toContain("Sky Replacement: Flip");
  });
});

describe("the mask brushes and view", () => {
  it("hold the canvas with the chosen brush and show its settings", () => {
    const rig = start(WITH_SKY);
    show(rig);
    fireEvent.click(screen.getByText("Add water"));
    expect(rig.tool()).not.toBeNull();
    expect(ui().getState().tool).toBe("addWater");
    expect(rig.sliders(document.body).map((s) => s.label)).toContain("Strength");
    fireEvent.click(screen.getByText("Add water"));
    expect(rig.tool()).toBeNull();
  });

  it("shows the mask in the live view only, and lets go of it when the extension stops", () => {
    const rig = start(WITH_SKY);
    show(rig);
    fireEvent.click(screen.getByRole("checkbox", { name: /Show mask/ }));
    expect(rig.viewValues()).toEqual({ [PARAM.view]: 1 });
    act(() => deactivate());
    expect(rig.viewValues()).toBeNull();
  });

  it("offers Clear once the photo has strokes, which removes them as one step", async () => {
    const strokes = [{ target: "sky", dir: 1, amount: 1, feather: 0, dabs: [0.5, 0.5, 0.1] }];
    const rig = start({ ...WITH_SKY, [PARAM.strokes]: strokes });
    show(rig);
    fireEvent.click(screen.getByText("Clear"));
    await waitFor(() => expect(rig.params()[PARAM.strokes]).toBeUndefined());
    expect(rig.commits).toContain("Sky Replacement: Clear strokes");
  });
});
