// Sky Replacement, a Safelight extension (GPL-3.0-or-later).
// The Develop panel: the sky library to pick from, then the new sky's place
// and look, its edge (with the mask brushes), the relight and the reflection.

import { addSkies, chooseSky, detect, removeSky, runningController, setShowMask, setTool } from "./actions";
import type { SkyController } from "./controller";
import type { SkyRecord } from "./library/library";
import { DEFAULTS, FULL_NAMES, LABELS, PARAM, RANGES, readParams, skyOf, type SliderKey } from "./params";
import { React, api } from "./rt";
import { busyText, TOOL_LABELS, ui, type Tool } from "./store";

const TITLE = "Sky Replacement";

export const TIPS: Record<SliderKey | "detect" | "add" | "noSky" | "rename" | "remove" | "showMask" | "clear" | Exclude<Tool, "none"> | "size" | "brushFeather" | "strength", string> = {
  detect: "Find the sky and any water in the photo. The first time, this downloads the sky model (PP-MobileSeg, about 24 MB) and keeps it.",
  add: "Add sky photos to your library: JPEG, PNG, WebP or AVIF. They are kept on this computer.",
  noSky: "Take the new sky off this photo. Its settings and brush strokes are kept.",
  rename: "The sky's name in your library.",
  remove: "Remove this sky from your library. Photos that use it show their own sky until you choose another.",
  amount: "How much of the new sky, its relight and its reflection to lay over the photo.",
  exposure: "Brighten or darken the new sky, in stops. The relight follows it.",
  scale: "Enlarge the sky about the horizon.",
  posX: "Move the sky left or right, as far as it overhangs the frame.",
  posY: "Lower the sky behind the horizon, as far as it reaches above the frame.",
  flip: "Mirror the sky left to right.",
  edge: "Grow (right) or shrink (left) the sky's edge.",
  feather: "How softly the new sky's edge blends into the photo.",
  horizonBlend: "Fade the new sky into the photo's own just above the horizon, keeping the haze there.",
  relightBrightness: "Brighten or darken the rest of the photo toward the new sky's brightness.",
  relightColour: "Tint the rest of the photo toward the new sky's colour.",
  reflection: "Show the new sky in water, where the water reflects the sky.",
  ripple: "Soften the reflection up and down, as moving water does.",
  showMask: "Show the sky (blue) and the water (green) over the photo.",
  clear: "Remove all brush strokes on the mask.",
  addSky: "Paint where the photo shows sky that wasn't found.",
  removeSky: "Paint where something was taken for sky that isn't.",
  addWater: "Paint water, wet sand or puddles that should reflect the new sky.",
  removeWater: "Paint where something was taken for water that isn't.",
  size: "The brush's size.",
  brushFeather: "How softly the brush's edge fades.",
  strength: "The brush's opacity: how far one stroke moves the mask.",
};

const snap = (v: number, step: number) => Number((Math.round(v / step) * step).toFixed((String(step).split(".")[1] ?? "").length));

const endPreview = () => ui().setState({ brushPreview: false });

/** The library's skies with object URLs for their thumbnails, kept current. */
function useSkies(controller: SkyController | null): { sky: SkyRecord; url: string }[] | null {
  const [skies, setSkies] = React.useState<{ sky: SkyRecord; url: string }[] | null>(null);
  React.useEffect(() => {
    if (!controller) return;
    let live = true;
    let urls: string[] = [];
    const load = async () => {
      const list = await controller.library.list();
      if (!live) return;
      for (const u of urls) URL.revokeObjectURL(u);
      const next = list.map((sky) => ({ sky, url: URL.createObjectURL(sky.thumb) }));
      urls = next.map((n) => n.url);
      setSkies(next);
    };
    void load();
    const stop = controller.onChange(() => void load());
    return () => {
      live = false;
      stop();
      for (const u of urls) URL.revokeObjectURL(u);
    };
  }, [controller]);
  return skies;
}

function useRevision(controller: SkyController | null): number {
  const [revision, setRevision] = React.useState(0);
  React.useEffect(() => controller?.onChange(() => setRevision((r) => r + 1)), [controller]);
  return revision;
}

export function SkyPanel() {
  const { Slider } = api.components;
  const { Button, ProgressBar, Row, Section, Stack, TextInput, Toggle, tokens } = api.ui;
  const brushDefaults = api.develop.brush.defaults;
  const scope = api.develop.useParamScope();
  const t = api.i18n.useT();
  const bag = scope.getParams();
  const params = readParams(bag);
  const chosen = skyOf(bag);
  const state = ui()();
  const held = api.develop.useCanvasToolHeld();
  const tool: Tool = held ? state.tool : "none";
  const controller = runningController();
  useRevision(controller);
  const loaded = useSkies(controller);
  const skies = loaded ?? [];
  const fileInput = React.useRef<HTMLInputElement | null>(null);
  const [naming, setNaming] = React.useState<string | null>(null);
  if (!controller) return null;
  const hasMask = controller.openMask() !== null;
  const strokes = controller.ownStrokes(bag);
  const current = skies.find((s) => s.sky.id === chosen)?.sky ?? null;
  const busy = !!state.busy;

  const slider = (key: SliderKey) => (
    <Slider
      key={key}
      title={t(TIPS[key])}
      label={t(LABELS[key])}
      value={snap(params[key], RANGES[key].step)}
      min={RANGES[key].min}
      max={RANGES[key].max}
      step={RANGES[key].step}
      defaultValue={DEFAULTS[key]}
      onChange={(v) => scope.setParams({ [PARAM[key]]: v })}
      onCommit={() => scope.commit(`${TITLE}: ${FULL_NAMES[key]}`)}
    />
  );

  const brushButton = (brush: Exclude<Tool, "none">) => (
    <Button
      key={brush}
      variant="secondary"
      size="sm"
      active={tool === brush}
      title={t(TIPS[brush])}
      onClick={() => setTool(tool === brush ? "none" : brush)}
    >
      {t(TOOL_LABELS[brush])}
    </Button>
  );

  const busyEnglish = busyText(state.busy);
  const busyLabel = busyEnglish && t(busyEnglish);
  const status = (
    <>
      {busyLabel && (
        <Stack gap={4}>
          <span style={{ color: tokens.textSecondary }}>{busyLabel}</span>
          <ProgressBar indeterminate label={busyLabel} />
        </Stack>
      )}
      {state.error && (
        <Row gap={6} align="flex-start">
          <span style={{ color: tokens.textSecondary, flex: 1 }}>{state.error}</span>
          <Button variant="ghost" size="sm" aria-label={t("Dismiss")} onClick={() => ui().setState({ error: null })}>
            ✕
          </Button>
        </Row>
      )}
      {chosen && loaded && !current && (
        <span style={{ color: tokens.textSecondary }}>{t("This photo's sky isn't in your library on this computer.")}</span>
      )}
    </>
  );

  const library = (
    <Section
      title={t("Skies")}
      right={
        <Button variant="ghost" size="sm" title={t(TIPS.add)} disabled={busy} onClick={() => fileInput.current?.click()}>
          {t("Add skies…")}
        </Button>
      }
    >
      <input
        ref={fileInput}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/avif"
        multiple
        hidden
        aria-label={t("Add skies")}
        onChange={(e) => {
          const files = [...(e.currentTarget.files ?? [])];
          e.currentTarget.value = "";
          if (files.length > 0) void addSkies(files);
        }}
      />
      <div role="listbox" aria-label={t("Skies")} style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 4 }}>
        {skies.map(({ sky, url }) => (
          <button
            key={sky.id}
            role="option"
            aria-selected={sky.id === chosen}
            title={sky.name}
            disabled={busy}
            onClick={() => void chooseSky(sky.id, sky.name)}
            style={{
              padding: 0,
              aspectRatio: "3 / 2",
              background: `center / cover no-repeat url("${url}")`,
              border: `2px solid ${sky.id === chosen ? tokens.accent : "transparent"}`,
              borderRadius: 3,
              cursor: "pointer",
            }}
          />
        ))}
      </div>
      {current && (
        <Row gap={6} style={{ marginTop: 6 }}>
          <TextInput
            title={t(TIPS.rename)}
            style={{ flex: 1, minWidth: 0 }}
            aria-label={t("Sky name")}
            value={naming ?? current.name}
            onChange={setNaming}
            onBlur={() => {
              if (naming !== null) void controller.library.rename(current.id, naming);
              setNaming(null);
            }}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          />
          <Button variant="ghost" size="sm" title={t(TIPS.remove)} onClick={() => void controller.library.remove(current.id)}>
            {t("Remove")}
          </Button>
        </Row>
      )}
    </Section>
  );

  if (!hasMask && !chosen) {
    return (
      <Stack gap={6} style={{ padding: 12 }}>
        <Row gap={6}>
          <Button variant="primary" size="sm" title={t(TIPS.detect)} disabled={busy} onClick={() => void detect()}>
            {t("Detect sky")}
          </Button>
        </Row>
        {library}
        {status}
      </Stack>
    );
  }

  return (
    <Stack gap={6} style={{ padding: 12 }}>
      {!hasMask && (
        <Row gap={6}>
          <Button variant="primary" size="sm" title={t(TIPS.detect)} disabled={busy} onClick={() => void detect()}>
            {t("Detect sky")}
          </Button>
        </Row>
      )}
      {library}
      {chosen && (
        <>
          {slider("amount")}
          <Section
            title={t("Sky")}
            right={
              <Button variant="ghost" size="sm" title={t(TIPS.noSky)} disabled={busy} onClick={() => void removeSky()}>
                {t("No sky")}
              </Button>
            }
          >
            <Stack gap={2}>
              {slider("exposure")}
              {slider("scale")}
              {slider("posX")}
              {slider("posY")}
              <Toggle
                title={t(TIPS.flip)}
                label={t(LABELS.flip)}
                checked={params.flip > 0.5}
                onChange={(on) => {
                  scope.setParams({ [PARAM.flip]: on ? 1 : 0 });
                  scope.commit(`${TITLE}: Flip`);
                }}
              />
            </Stack>
          </Section>
        </>
      )}
      <Section
        title={t("Edge")}
        right={
          strokes.length > 0 ? (
            <Button variant="ghost" size="sm" title={t(TIPS.clear)} onClick={() => void controller.paint([], `${TITLE}: Clear strokes`)}>
              {t("Clear")}
            </Button>
          ) : null
        }
      >
        <Stack gap={2}>
          {slider("edge")}
          {slider("feather")}
          {slider("horizonBlend")}
          <Row gap={6} wrap>
            {brushButton("addSky")}
            {brushButton("removeSky")}
            {brushButton("addWater")}
            {brushButton("removeWater")}
          </Row>
          {tool !== "none" && (
            <>
              <Slider
                title={t(TIPS.size)}
                label={t("Size")}
                value={Math.round(state.brushSize * 100)}
                min={1}
                max={50}
                step={1}
                defaultValue={Math.round(brushDefaults.size * 100)}
                onChange={(v) => ui().setState({ brushSize: v / 100, brushPreview: true })}
                onCommit={endPreview}
              />
              <Slider
                title={t(TIPS.brushFeather)}
                label={t("Feather")}
                value={Math.round(state.brushFeather * 100)}
                min={0}
                max={100}
                step={1}
                defaultValue={Math.round(brushDefaults.feather * 100)}
                onChange={(v) => ui().setState({ brushFeather: v / 100, brushPreview: true })}
                onCommit={endPreview}
              />
              <Slider
                title={t(TIPS.strength)}
                label={t("Opacity")}
                value={Math.round(state.brushAmount * 100)}
                min={1}
                max={100}
                step={1}
                defaultValue={100}
                onChange={(v) => ui().setState({ brushAmount: v / 100 })}
              />
            </>
          )}
          <Toggle title={t(TIPS.showMask)} label={t("Show mask")} checked={state.showMask} onChange={setShowMask} />
        </Stack>
      </Section>
      {chosen && (
        <>
          <Section title={t("Relight")}>
            <Stack gap={2}>
              {slider("relightBrightness")}
              {slider("relightColour")}
            </Stack>
          </Section>
          <Section title={t("Reflection")}>
            <Stack gap={2}>
              {slider("reflection")}
              {slider("ripple")}
            </Stack>
          </Section>
        </>
      )}
      {status}
    </Stack>
  );
}
