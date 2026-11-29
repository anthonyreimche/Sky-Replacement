// Sky Replacement, a Safelight extension (GPL-3.0-or-later).
// The on-image brush: strokes add or remove sky or water under the official
// brush, shown as they are painted and kept as one undo step each. Ctrl, Cmd
// or Space held hands the pointer to the canvas's pan and zoom: core does
// that for a zoomable tool.

import type { PointerEvent as ReactPointerEvent } from "react";
import { openStrokes, paintDone, paintLive, strokeFor, strokeLabel } from "./actions";
import { React, api } from "./rt";
import type { OverlayRect2 } from "./safelight";
import { readStrokes, roundDab, type MaskStroke } from "./seg/strokes";
import { ui } from "./store";

interface Gesture {
  stroke: MaskStroke;
  before: MaskStroke[];
  last: { x: number; y: number };
}

export function SkyOverlay(_props: { rect: OverlayRect2 }) {
  const { toImage, radiusToScreen } = api.develop.useDevelopOverlay();
  const state = ui()();
  const root = React.useRef<HTMLDivElement | null>(null);
  const [gesture, setGesture] = React.useState<Gesture | null>(null);
  const [pointer, setPointer] = React.useState<{ x: number; y: number } | null>(null);
  const tool = state.tool;

  React.useEffect(() => api.develop.setCanvasCursor("crosshair", { priority: 20 }), []);

  const ringPx = radiusToScreen ? radiusToScreen(state.brushSize) : 0;

  const dabAt = (p: { x: number; y: number }): number[] | null => {
    if (!toImage) return null;
    const uv = toImage(p.x, p.y);
    return [roundDab(uv.x), roundDab(uv.y), roundDab(state.brushSize)];
  };

  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !root.current || tool === "none") return;
    const p = api.develop.framePoint(root.current, e.clientX, e.clientY);
    const dab = dabAt(p);
    if (!dab) return;
    root.current.setPointerCapture(e.pointerId);
    const stroke = strokeFor(tool, dab);
    const before = readStrokes(openStrokes());
    setGesture({ stroke, before, last: p });
    paintLive([...before, stroke]);
  };

  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!root.current) return;
    const p = api.develop.framePoint(root.current, e.clientX, e.clientY);
    setPointer(p);
    if (!gesture) return;
    if (Math.hypot(p.x - gesture.last.x, p.y - gesture.last.y) < Math.max(2, ringPx * 0.25)) return;
    const dab = dabAt(p);
    if (!dab) return;
    const stroke = { ...gesture.stroke, dabs: [...gesture.stroke.dabs, ...dab] };
    setGesture({ ...gesture, stroke, last: p });
    paintLive([...gesture.before, stroke]);
  };

  const onUp = () => {
    const g = gesture;
    setGesture(null);
    if (!g || tool === "none") return;
    void paintDone([...g.before, g.stroke], strokeLabel(tool));
  };

  return (
    <div
      ref={root}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onPointerLeave={() => setPointer(null)}
      style={{ position: "absolute", inset: 0, touchAction: "none" }}
    >
      {tool !== "none" && (
        <api.develop.BrushCursor
          at={state.brushPreview ? "centre" : pointer}
          size={state.brushSize}
          feather={state.brushFeather}
          erase={tool === "removeSky" || tool === "removeWater"}
        />
      )}
    </div>
  );
}
