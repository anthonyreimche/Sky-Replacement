// Sky Replacement, a Safelight extension (GPL-3.0-or-later).
// The GPU side, as look.ts says it in plain functions.
//
//   pass    reflections: over water below the waterline, the new sky over
//           the old at the mirrored point (blurred up and down by Ripple
//           blur), and in alpha how much of it to lay on (Reflection,
//           Amount, the water, and how much of the mirrored point is sky).
//           Reads the image as edited up to the stage, by exact fetches.
//   inline  the relight (or the reflection where there is one) on the
//           photo, then the new sky over it by the mask's sky, its edge
//           moved by Edge and Feather and faded at the horizon.
//
// The mask texture holds sky in red and water in green with alpha 0.5; the
// sky texture holds the sky's sRGB below one marker row. The opaque black
// core draws for a variant it holds no data for fails both checks, and the
// photo is left as it is. Reads are explicit-LOD or fetches, so ANGLE on
// D3D11 keeps the branches around them.

import { EDGE_SPAN, FEATHER_MIN, FEATHER_SPAN, HORIZON_BAND, RATIO_MAX, RATIO_MIN, RELIGHT_MAX_STOPS, RELIGHT_SHARE, RIPPLE_SPAN } from "./look";

const f = (v: number): string => {
  const s = v.toPrecision(9);
  return /[.e]/.test(s) ? s : `${s}.0`;
};

/** Ripple blur taps either side of the mirrored point. */
export const RIPPLE_TAPS = 3;

/** Shared by the pass and the inline: no uniform of the stage's, only its
 *  textures (mask, sky), which both see. */
export const HELPERS = `
float srLuma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
vec3 srLin(vec3 s) {
  return mix(s / 12.92, pow((s + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), s));
}
bool srMaskOk() {
  float a = texelFetch(mask, ivec2(0), 0).a;
  return a > 0.3 && a < 0.7;
}
bool srSkyOk() {
  vec4 t = texelFetch(sky, ivec2(0), 0);
  return t.a > 0.3 && t.a < 0.7 && t.r > 0.9 && t.g < 0.1;
}
float srEdge(float m, float edgeV, float featherV) {
  float t = 0.5 - ${f(EDGE_SPAN)} * edgeV / 100.0;
  float w = ${f(FEATHER_MIN)} + ${f(FEATHER_SPAN)} * featherV / 100.0;
  return smoothstep(t - w, t + w, m);
}
float srFade(float v, float hz, float blend) {
  float band = ${f(HORIZON_BAND)} * hz * blend / 100.0;
  return band <= 1e-6 ? 1.0 : 1.0 - smoothstep(hz - band, hz, v);
}
vec4 srRect(float aspect, float hz, float scaleV, float posXV, float posYV) {
  ivec2 ts = textureSize(sky, 0);
  float skyAspect = float(ts.x) / float(max(ts.y - 1, 1));
  float h = max(max(aspect / skyAspect, hz), 1e-3) * scaleV / 100.0;
  float w = h * skyAspect;
  float cx = 0.5 * aspect + posXV / 100.0 * max(w - aspect, 0.0) * 0.5;
  float bottom = hz + posYV / 100.0 * max(h - hz, 0.0);
  return vec4(cx - 0.5 * w, bottom - h, w, h);
}
vec3 srSkyAt(vec2 uv, vec4 r, float aspect, float flipV) {
  float su = clamp((uv.x * aspect - r.x) / r.z, 0.0, 1.0);
  if (flipV > 0.5) su = 1.0 - su;
  float sv = clamp((uv.y - r.y) / r.w, 0.0, 1.0);
  float hh = float(textureSize(sky, 0).y);
  float tv = clamp((1.0 + sv * (hh - 1.0)) / hh, 1.5 / hh, 1.0 - 0.5 / hh);
  return srLin(textureLod(sky, vec2(su, tv), 0.0).rgb);
}
// A place past the photo's sides or top, mirrored back where the sky image
// ends short of it.
vec2 srMirror(vec2 uv, vec4 r, float aspect) {
  float x = uv.x * aspect;
  if (x < r.x) x = 2.0 * r.x - x;
  if (x > r.x + r.z) x = 2.0 * (r.x + r.z) - x;
  return vec2(x / aspect, uv.y < r.y ? 2.0 * r.y - uv.y : uv.y);
}
vec3 srRelight(vec3 oldS, vec3 newS, float ev, float rb, float rc, float a) {
  float lo = max(srLuma(oldS), 1e-6);
  float lnRaw = max(srLuma(newS), 1e-6);
  float stops = clamp(log2(lnRaw * exp2(ev) / lo), ${f(-RELIGHT_MAX_STOPS)}, ${f(RELIGHT_MAX_STOPS)});
  float gB = exp2(stops * ${f(RELIGHT_SHARE)} * rb * a / 100.0);
  float k = ${f(RELIGHT_SHARE)} * rc * a / 100.0;
  vec3 tint = pow((max(newS, vec3(1e-6)) / lnRaw) / (max(oldS, vec3(1e-6)) / lo), vec3(k));
  return gB * tint / max(srLuma(tint), 1e-6);
}
`;

/** The pass leads with highp ints: its texel indices reach past 8K frames. */
export const PASS_HELPERS = `precision highp int;
${HELPERS}`;

export const PASS_GLSL = `
vec4 srOut = vec4(1.0, 1.0, 1.0, 0.0);
vec2 srUv = vUv;
float srWl = geo.z;
if (geo.w > 0.5 && srUv.y > srWl && srMaskOk() && srSkyOk()) {
  float srWater = textureLod(mask, srUv, 0.0).g;
  if (srWater > 0.0) {
    vec4 srR = srRect(geo.x, geo.y, scale, posX, posY);
    float srSpan = ${f(RIPPLE_SPAN)} * ripple / 100.0;
    vec2 srFrame = 1.0 / uTexel;
    vec3 srOld = vec3(0.0);
    vec3 srNew = vec3(0.0);
    float srSk = 0.0;
    float srSum = 0.0;
    for (int i = -${RIPPLE_TAPS}; i <= ${RIPPLE_TAPS}; i++) {
      float srMy = 2.0 * srWl - srUv.y + float(i) / ${f(RIPPLE_TAPS)} * srSpan;
      float srWt = (1.0 - abs(float(i)) / ${f(RIPPLE_TAPS + 1)}) * step(0.0, srMy) * step(srMy, srWl);
      vec2 srM = vec2(srUv.x, clamp(srMy, 0.0, srWl));
      ivec2 srT = clamp(ivec2(srM * srFrame), ivec2(0), ivec2(srFrame) - 1);
      srOld += srWt * fetchInput(srT);
      srNew += srWt * srSkyAt(srM, srR, geo.x, flip);
      srSk += srWt * srEdge(textureLod(mask, srM, 0.0).r, edge, feather);
      srSum += srWt;
    }
    if (srSum > 0.0) {
      vec3 srRatio = clamp(srNew * exp2(exposure) / max(srOld, vec3(1e-4)), ${f(RATIO_MIN)}, ${f(RATIO_MAX)});
      srOut = vec4(srRatio, reflection / 100.0 * amount / 100.0 * (srSk / srSum) * srWater);
    }
  }
}
c = srOut;
`;

/** The inline: `result` names the pass's result sampler (stage.ts). `places`:
 *  whether Safelight tells a stage where a pixel past the photo's edge lies.
 *  Where another extension fills the frame there, the pixel shows a copy from
 *  elsewhere in the photo: what the copy shows (srcUv) says whether it is sky,
 *  and where it lies (slPlaceUv) which part of the new sky belongs there. While
 *  that extension measures what the photo's tools do to its light, every pixel
 *  lies far outside, and the stage stays out of it. */
export function inlineGlsl(result: string, places: boolean): string {
  const at = places ? "srAt" : "srcUv";
  return `
if (srMaskOk()${places ? " && slPlaceUv.x > -100.0" : ""}) {
  vec4 srM = textureLod(mask, srcUv, 0.0);
  if (view > 0.5) {
    float srS = srEdge(srM.r, edge, feather);
    lin = mix(lin, vec3(0.1, 0.35, 1.0), 0.6 * srS);
    lin = mix(lin, vec3(0.0, 0.8, 0.4), 0.5 * srM.g * (1.0 - srS));
  } else if (amount >= 0.5 && geo.w > 0.5 && srSkyOk()) {
    float srA = amount / 100.0;
    vec4 srR = srRect(geo.x, geo.y, scale, posX, posY);${places ? `
    vec2 srAt = srcUv;
    if (slPlaceUv != srcUv) srAt = srMirror(slPlaceUv, srR, geo.x);` : ""}
    float srK = srEdge(srM.r, edge, feather) * srFade(${at}.y, geo.y, horizonBlend) * srA;
    vec3 srNew = srSkyAt(${at}, srR, geo.x, flip) * exp2(exposure);
    vec3 srG = oldSky.w > 0.5 && newSky.w > 0.5
      ? srRelight(oldSky.rgb, newSky.rgb, exposure, relightBrightness, relightColour, srA)
      : vec3(1.0);
    vec4 srRf = reflection >= 0.5 ? textureLod(${result}, srcUv, 0.0) : vec4(1.0, 1.0, 1.0, 0.0);
    lin = mix(lin * mix(srG, srRf.rgb, clamp(srRf.a, 0.0, 1.0)), srNew, srK);
  }
}
`;
}
