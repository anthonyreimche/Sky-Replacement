import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const howTo = readFileSync(resolve(__dirname, "../README.md"), "utf8").split("## How to use it")[1]?.split("## Things to know")[0] ?? "";

describe("the README's How to use it", () => {
  it("names every control the panel shows", () => {
    for (const control of ["Detect sky", "Add skies…", "No sky", "Remove", "Amount", "Sky exposure", "Scale", "Horizontal", "Vertical", "Flip",
      "Edge", "Feather", "Horizon", "Show mask", "Add sky", "Remove sky", "Add water", "Remove water", "Clear", "Size", "Opacity",
      "Brightness", "Colour", "Reflection", "Ripple blur"]) {
      expect(howTo, control).toContain(`**${control}**`);
    }
  });
});
