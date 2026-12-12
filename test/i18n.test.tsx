// Sky Replacement in the interface's language (Safelight 3.2.11, #326). Its
// text is keyed by the English: the panel reads it through api.i18n, what it
// registers (the panel's title) Safelight translates under the same key, and
// what goes wrong is a SkyError the panel words in the language in use. Every
// locale file translates every key the extension shows.

import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import * as React from "react";
import { afterEach, describe, expect, it } from "vitest";
import { NO_MASK_YET, missingSky } from "../src/controller";
import { PANEL_ID, activate, deactivate } from "../src/index";
import { SkyError, say } from "../src/message";
import { TIPS } from "../src/Panel";
import { LABELS, PARAM, SKY_TEXTURE, STAGE_ID } from "../src/params";
import { TOOL_LABELS, busyText, ui } from "../src/store";
import manifest from "../safelight.json";
import { fakeApi, type Rig } from "./support/fake-api";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const LOCALES = join(ROOT, "locales");
const locale = (code: string): Record<string, string> =>
  JSON.parse(readFileSync(join(LOCALES, `${code}.json`), "utf8"));
const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

const WITH_SKY = { [PARAM.sky]: "a".repeat(32), [PARAM.amount]: 100 };
const STROKES = [{ target: "sky", dir: 1, amount: 1, feather: 0, dabs: [0.5, 0.5, 0.1] }];

afterEach(cleanup);

function show(rig: Rig) {
  const panel = rig.panels.find((p) => p.id === PANEL_ID);
  if (!panel) throw new Error("no panel");
  return render(React.createElement(panel.component));
}

/** Every literal the source hands to t() or a SkyError: the messages a test
 *  can't easily bring about, such as a worker that stops. */
function sourceLiterals(dir = join(ROOT, "src")): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) found.push(...sourceLiterals(path));
    else if (/\.tsx?$/.test(entry.name) && !entry.name.endsWith(".d.ts")) {
      for (const m of readFileSync(path, "utf8").matchAll(/\b(?:t|SkyError)\(\s*("(?:[^"\\]|\\.)*")/g)) found.push(JSON.parse(m[1]));
    }
  }
  return found;
}

/** Every key Sky Replacement shows: what it registers, what its panel asks for
 *  in the states it has, its label tables and every message it can show. */
async function shownKeys(): Promise<Set<string>> {
  const keys = new Set<string>([manifest.name, NO_MASK_YET, missingSky("x").key, ...sourceLiterals()]);
  for (const table of [TIPS, LABELS, TOOL_LABELS]) for (const v of Object.values(table)) keys.add(v);
  for (const busy of ["download", "detect", "import"] as const) keys.add(busyText(busy) ?? "");
  const rig = fakeApi({ ...WITH_SKY, [PARAM.strokes]: STROKES });
  activate(rig.api);
  for (const p of rig.panels) keys.add(p.title);
  show(rig);
  await screen.findByText("This photo's sky isn't in your library on this computer.");
  fireEvent.click(screen.getByText("Add sky"));
  act(() => ui().setState({ busy: "detect", error: "x" }));
  for (const k of rig.asked) keys.add(k);
  return keys;
}

describe("Sky Replacement in other languages", () => {
  it("declares the languages it ships, and needs the Safelight that reads them", () => {
    const files = readdirSync(LOCALES).map((f) => f.replace(/\.json$/, "")).sort();
    expect([...manifest.languages.available].sort()).toEqual(files);
    expect(manifest.minAppVersion).toBe("3.2.11");
  });
});

describe("Sky Replacement's panel in other languages", () => {
  afterEach(() => deactivate());

  it("translates every key it shows, in every language, with the same placeholders", async () => {
    const keys = [...(await shownKeys())].sort();
    for (const code of manifest.languages.available) {
      const table = locale(code);
      expect(keys.filter((k) => !(k in table)), `${code} is missing`).toEqual([]);
      expect(Object.keys(table).filter((k) => !keys.includes(k)), `${code} has unused`).toEqual([]);
      for (const k of keys) expect(placeholders(table[k]), `${code} ${k}`).toEqual(placeholders(k));
    }
  });

  it("draws the panel in the language in use, and keeps Undo's step names in English", () => {
    const zh = locale("zh-Hans");
    const rig = fakeApi(WITH_SKY, { language: "zh-Hans", messages: zh });
    activate(rig.api);
    show(rig);
    expect(screen.getByText(zh["Detect sky"]).getAttribute("title")).toBe(zh[TIPS.detect]);
    expect(screen.getByRole("listbox", { name: zh.Skies })).toBeTruthy();
    const amount = rig.sliders(document.body)[0];
    expect(amount.label).toBe(zh.Amount);
    amount.onCommit?.();
    expect(rig.commits).toEqual(["Sky Replacement: Amount"]);
  });

  it("says what went wrong in the language in use", async () => {
    const fr = locale("fr");
    const rig = fakeApi({}, { language: "fr", messages: fr });
    activate(rig.api);
    show(rig);
    fireEvent.click(screen.getByText(fr["Detect sky"]));
    // The fake network hands back one byte, which isn't the model.
    await waitFor(() => expect(ui().getState().error).toBe(fr["The downloaded sky model isn't the expected file, so it wasn't used."]));
  });

  it("refuses a sky its library doesn't hold in the language in use, for the export's note", async () => {
    const fr = locale("fr");
    const rig = fakeApi({}, { language: "fr", messages: fr });
    activate(rig.api);
    const provide = rig.providers.get(`${STAGE_ID}.${SKY_TEXTURE}`);
    const id = "b".repeat(32);
    await expect(provide?.(id, new AbortController().signal)).rejects.toThrow(fr[missingSky(id).key].replace("{id}", id.slice(0, 8)));
  });

  it("words an error it carries in the same language, and keeps the English as the message", () => {
    const de = locale("de");
    const unreadable = new SkyError("{name} couldn't be read as an image: {reason}", {
      name: "Wolken",
      reason: new SkyError("the window couldn't draw it"),
    });
    expect(unreadable.message).toBe("Wolken couldn't be read as an image: the window couldn't draw it");
    const t = (key: string, values: Readonly<Record<string, string | number>> = {}) =>
      (de[key] ?? key).replace(/\{(\w+)\}/g, (token, name: string) => String(values[name] ?? token));
    expect(say(unreadable, t)).toBe(`Wolken konnte nicht als Bild gelesen werden: ${de["the window couldn't draw it"]}`);
    expect(say(new Error("offline"), t)).toBe("offline");
  });
});
