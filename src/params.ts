// Sky Replacement, a Safelight extension (GPL-3.0-or-later).
// The extension's ids and the photo's values, as the param bag keeps them.

export const EXT_ID = "sky-replacement";
export const STAGE_ID = `${EXT_ID}.sky`;

/** The slider uniforms; the bag keeps them under "{STAGE_ID}.{key}". */
export const SLIDER_KEYS = [
  "amount",
  "exposure",
  "posX",
  "posY",
  "scale",
  "flip",
  "edge",
  "feather",
  "horizonBlend",
  "relightBrightness",
  "relightColour",
  "reflection",
  "ripple",
] as const;
export type SliderKey = (typeof SLIDER_KEYS)[number];

/** Uniforms worked out from the photo (computed: they ride the edit without
 *  counting as one). geo: the frame's aspect, the horizon and the waterline
 *  (source v, 0 at the top) and 1 once known. oldSky / newSky: the mean
 *  scene-linear colour of the photo's own sky and of the new sky where it
 *  shows, and 1 once known. */
export const COMPUTED_KEYS = ["geo", "oldSky", "newSky"] as const;
export type ComputedKey = (typeof COMPUTED_KEYS)[number];

/** The contents of a file saved again that the photo's sky was found in, as a
 *  number; absent for a file as it was imported. No shader reads it: core draws
 *  an edited photo's grid preview again when a computed value changes, and the
 *  others may come out the same. */
export const FOUND_KEY = "found";

/** The per-photo mask texture: one variant per photo, named by its id. */
export const MASK_TEXTURE = "mask";
/** The sky texture: its variant is the sky's library id, named by the bag. */
export const SKY_TEXTURE = "sky";
/** The brush strokes on the mask, a MaskStroke[] (seg/strokes.ts). */
export const STROKES_KEY = "strokes";

export const qualified = (key: string): string => `${STAGE_ID}.${key}`;

export const PARAM = {
  ...(Object.fromEntries(SLIDER_KEYS.map((k) => [k, qualified(k)])) as Record<SliderKey, string>),
  ...(Object.fromEntries(COMPUTED_KEYS.map((k) => [k, qualified(k)])) as Record<ComputedKey, string>),
  [FOUND_KEY]: qualified(FOUND_KEY),
  view: qualified("view"),
  sky: qualified(SKY_TEXTURE),
  strokes: qualified(STROKES_KEY),
} as const;

export type Params = Record<SliderKey, number>;

export const DEFAULTS: Params = {
  amount: 0,
  exposure: 0,
  posX: 0,
  posY: 0,
  scale: 100,
  flip: 0,
  edge: 0,
  feather: 50,
  horizonBlend: 20,
  relightBrightness: 50,
  relightColour: 50,
  reflection: 60,
  ripple: 20,
};

/** The amount a photo starts at when it is given a sky. */
export const START_AMOUNT = 100;

export const RANGES: Readonly<Record<SliderKey, { min: number; max: number; step: number }>> = {
  amount: { min: 0, max: 100, step: 1 },
  exposure: { min: -3, max: 3, step: 0.05 },
  posX: { min: -100, max: 100, step: 1 },
  posY: { min: 0, max: 100, step: 1 },
  scale: { min: 100, max: 300, step: 1 },
  flip: { min: 0, max: 1, step: 1 },
  edge: { min: -100, max: 100, step: 1 },
  feather: { min: 0, max: 100, step: 1 },
  horizonBlend: { min: 0, max: 100, step: 1 },
  relightBrightness: { min: 0, max: 100, step: 1 },
  relightColour: { min: 0, max: 100, step: 1 },
  reflection: { min: 0, max: 100, step: 1 },
  ripple: { min: 0, max: 100, step: 1 },
};

export const LABELS: Readonly<Record<SliderKey, string>> = {
  amount: "Amount",
  exposure: "Sky exposure",
  posX: "Horizontal",
  posY: "Vertical",
  scale: "Scale",
  flip: "Flip",
  edge: "Edge",
  feather: "Feather",
  horizonBlend: "Horizon",
  relightBrightness: "Brightness",
  relightColour: "Colour",
  reflection: "Reflection",
  ripple: "Ripple blur",
};

/** Full names, for history steps and the stage's uniforms. A label shortened to
 *  fit core's label column leans on its section header, which neither shows. */
export const FULL_NAMES: Readonly<Record<SliderKey, string>> = {
  ...LABELS,
  horizonBlend: "Horizon blend",
  relightBrightness: "Relight brightness",
  relightColour: "Relight colour",
};

/** The photo's param bag: values from presets, pastes and older versions arrive unchecked, so every read validates. */
export type Bag = Readonly<Record<string, unknown>>;

const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** The photo's slider values; a missing or broken value reads as its default,
 *  one out of range as the nearest end of it. */
export function readParams(bag: Bag): Params {
  const out = { ...DEFAULTS };
  for (const key of SLIDER_KEYS) {
    const v = bag[PARAM[key]];
    if (finite(v)) out[key] = Math.min(RANGES[key].max, Math.max(RANGES[key].min, v));
  }
  out.flip = out.flip >= 0.5 ? 1 : 0;
  return out;
}

/** The library id of the photo's sky, or null when it has none. */
export function skyOf(bag: Bag | null | undefined): string | null {
  const v = bag?.[PARAM.sky];
  return typeof v === "string" && /^[0-9a-f]{16,64}$/.test(v) ? v : null;
}

export type Vec4 = readonly [number, number, number, number];

const isVec4 = (v: unknown): v is Vec4 => Array.isArray(v) && v.length === 4 && v.every(finite);

/** A computed vec4, or null while it isn't known (absent, broken, or its
 *  fourth component isn't 1). */
export function readVec4(bag: Bag, key: ComputedKey): Vec4 | null {
  const v = bag[PARAM[key]];
  return isVec4(v) && v[3] === 1 ? v : null;
}

/** What a photo needs written to drop its sky: every value of the stage's. */
export function clearedPatch(): Record<string, undefined> {
  return Object.fromEntries(Object.values(PARAM).map((k) => [k, undefined]));
}
