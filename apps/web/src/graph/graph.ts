import type { Motion, MotionFrame } from "../motion/engine";
import { IDLE_STOP_MS, type Variant } from "../motion/policy";
import { parseCurve, parseDuration } from "./ease";
import { AREAS, type AreaId } from "./data";
import { areaPart, buildScene } from "./scene";

// Pointer parallax in pixels at the screen edge: the deepest layer moves exactly this much and
// the others a share of it (LAYER_DEPTH), so no layer moves more than a few pixels.
export const PARALLAX_PX = 6;
// Share of PARALLAX_PX each layer moves, from the first layer to the deepest.
export const LAYER_DEPTH = [0.5, 0.75, 1];
// Nothing is drawn more opaque than this, so text over the graph keeps its contrast (see the test).
export const GRAPH_MAX_ALPHA = 0.05;
// A lit part of the graph and the practice-area labels are drawn at this alpha. It is the
// ceiling the contrast test judges for them, stacked on the graph beneath them.
export const GRAPH_STRONG_ALPHA = 0.05;
// Where no text sits, a lit part and the labels are drawn again at this alpha, so a viewer can
// see them: it brings both to the 3:1 WCAG sets for graphics against the page, in either theme.
export const GRAPH_OPEN_ALPHA = 0.7;
// How far past a text box the open drawing is cleared, so no anti-aliased edge reaches the text.
const TEXT_CLEARANCE = 2;
const NODE_RADIUS = 3;
const HIGHLIGHT_RADIUS = 4.5;
// How far an edge's glow spreads, in pixels.
const GLOW_PX = 4;
const LABEL_PX = 12;
const LABEL_GAP = 8;
// The labels come in while the nodes sort themselves into layers.
const LABELS_FROM = 0.3;
const LABELS_SPAN = 0.2;

export interface AreaLabel {
  id: AreaId;
  label: string;
}

// Where a piece of the page's text sits in the window, as getBoundingClientRect gives it.
export type Box = Pick<DOMRectReadOnly, "left" | "top" | "width" | "height">;

export interface Graph {
  // Lights the part of the graph an area stands for; null puts the lights out.
  highlight(area: AreaId | null): void;
}

export type Host = Pick<
  Window & typeof globalThis,
  | "matchMedia"
  | "addEventListener"
  | "getComputedStyle"
  | "innerWidth"
  | "innerHeight"
  | "devicePixelRatio"
> & {
  document: { documentElement: HTMLElement; fonts?: { ready: Promise<unknown> } };
};

// The engine owns the frame loop, the idle rest, the hidden-tab stop and the variant (reduced
// motion, low power, frame budget); the graph only draws what each frame and variant say.
export function startGraph(
  canvas: HTMLCanvasElement,
  motion: Motion,
  win: Host = window,
  labels: readonly AreaLabel[] = [],
  // Where the page's text is now. Without it nothing is drawn above the strong alpha anywhere.
  textBoxes?: () => readonly Box[],
): Graph {
  const ctx = canvas.getContext("2d");
  if (!ctx) return { highlight() {} };
  const root = win.document.documentElement;
  // Pointer parallax needs a fine pointer with hover, as NFR-009 says.
  const fineQuery = win.matchMedia("(pointer: fine) and (hover: hover)");
  const schemeQuery = win.matchMedia("(prefers-color-scheme: light)");

  let width = 0;
  let height = 0;
  let shown = 0;
  let pointer = { x: 0, y: 0 };
  let offset = { x: 0, y: 0 };
  let variant: Variant | undefined;
  let started = false;
  // The lit area and how far its light has come on, 0 to 1.
  let target: AreaId | null = null;
  let shownArea: AreaId | null = null;
  let lit = 0;
  let calm = 0;

  // Colours, follow time and easing all come from tokens.css; read again when the theme changes.
  let ink = "#888";
  let accent = "#888";
  let muted = "#888";
  let bodyFont = "sans-serif";
  let followMs = 0;
  let ease = parseCurve("");
  const readTokens = () => {
    const style = win.getComputedStyle(root);
    const get = (name: string) => style.getPropertyValue(name).trim();
    ink = get("--text") || ink;
    accent = get("--accent") || accent;
    muted = get("--muted") || muted;
    bodyFont = get("--font-body") || bodyFont;
    followMs = parseDuration(get("--duration-follow"));
    ease = parseCurve(get("--ease-standard"));
  };

  const resize = () => {
    const ratio = win.devicePixelRatio || 1;
    width = win.innerWidth;
    height = win.innerHeight;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  };

  const draw = (time: number, progress: number, drift: number) => {
    const scene = buildScene(progress, time, drift, ease);
    ctx.clearRect(0, 0, width, height);
    ctx.lineWidth = 1;
    // Deeper layers move a little more, which reads as depth rather than a sliding sheet.
    const shift = (layer: number) => ({
      x: offset.x * LAYER_DEPTH[layer],
      y: offset.y * LAYER_DEPTH[layer],
    });
    const place = (n: { x: number; y: number; layer: number }) => {
      const s = shift(n.layer);
      return { x: n.x * width + s.x, y: n.y * height + s.y };
    };
    const trace = (
      edges: typeof scene.edges,
      reach: (edge: (typeof scene.edges)[number]) => number,
    ) => {
      ctx.beginPath();
      for (const edge of edges) {
        const from = place(edge.a);
        const to = place(edge.b);
        const share = reach(edge);
        ctx.moveTo(from.x, from.y);
        ctx.lineTo(from.x + (to.x - from.x) * share, from.y + (to.y - from.y) * share);
      }
      ctx.stroke();
    };
    // The part of the graph the lit area stands for, at the given alpha.
    const lightPart = (alpha: number) => {
      if (!shownArea || lit <= 0) return;
      const part = areaPart(shownArea);
      ctx.globalAlpha = alpha * lit;
      ctx.lineWidth = 2;
      ctx.strokeStyle = accent;
      ctx.fillStyle = accent;
      // The related paths show in full, drawn yet or not: the light says where to look.
      trace(
        scene.edges.filter((edge) => part.edges.has(edge.index)),
        () => 1,
      );
      ctx.beginPath();
      for (const node of scene.nodes) {
        if (!part.nodes.has(node.id)) continue;
        const { x, y } = place(node);
        ctx.moveTo(x + HIGHLIGHT_RADIUS, y);
        ctx.arc(x, y, HIGHLIGHT_RADIUS, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.lineWidth = 1;
    };
    const arrival = Math.min(1, Math.max(0, (progress - LABELS_FROM) / LABELS_SPAN));
    const writeLabels = (alpha: number) => {
      if (!labels.length || arrival <= 0) return;
      ctx.globalAlpha = alpha * arrival;
      ctx.fillStyle = muted;
      ctx.font = `${LABEL_PX}px ${bodyFont}`;
      for (const { id, label } of labels) {
        const node = scene.nodes.find((n) => n.id === AREAS[id].anchor);
        if (!node) continue;
        const { x, y } = place(node);
        // A label on the right half reads leftwards, so it never runs off the screen.
        const left = node.x > 0.6;
        ctx.textAlign = left ? "right" : "left";
        ctx.fillText(label, x + (left ? -LABEL_GAP : LABEL_GAP), y - LABEL_GAP);
      }
    };

    // The open pass, first: the lit part and the labels strong enough to see, then every text box
    // on screen cleared out of it, so under text only the faint pass below is ever drawn.
    if (textBoxes && ((shownArea && lit > 0) || (labels.length && arrival > 0))) {
      lightPart(GRAPH_OPEN_ALPHA);
      writeLabels(GRAPH_OPEN_ALPHA);
      ctx.globalCompositeOperation = "destination-out";
      ctx.globalAlpha = 1;
      ctx.fillStyle = "#000";
      for (const box of textBoxes()) {
        const off =
          box.left > width ||
          box.top > height ||
          box.left + box.width < 0 ||
          box.top + box.height < 0;
        if (off) continue;
        ctx.fillRect(
          box.left - TEXT_CLEARANCE,
          box.top - TEXT_CLEARANCE,
          box.width + TEXT_CLEARANCE * 2,
          box.height + TEXT_CLEARANCE * 2,
        );
      }
      ctx.globalCompositeOperation = "source-over";
    }

    // One path per colour and layer, painted once: where edges meet at a hub their alpha does not
    // compound, so the darkest pixel is a few faint coats, which the contrast test judges.
    // A path in the making is ink; once drawn it lights up in the accent colour.
    ctx.globalAlpha = GRAPH_MAX_ALPHA;
    ctx.shadowColor = accent;
    ctx.shadowBlur = GLOW_PX;
    // Before the paths draw, every edge shows as a thin loose line, fading as they take over.
    if (scene.loose > 0) {
      ctx.globalAlpha = GRAPH_MAX_ALPHA * scene.loose;
      ctx.strokeStyle = ink;
      trace(scene.edges, () => 1);
      ctx.globalAlpha = GRAPH_MAX_ALPHA;
    }
    const making = scene.edges.filter((edge) => edge.drawn > 0 && edge.drawn < 1);
    const granted = scene.edges.filter((edge) => edge.drawn >= 1);
    ctx.strokeStyle = ink;
    if (making.length) trace(making, (edge) => edge.drawn);
    ctx.strokeStyle = accent;
    if (granted.length) trace(granted, () => 1);
    ctx.shadowBlur = 0;
    ctx.fillStyle = accent;
    ctx.beginPath();
    for (const node of scene.nodes) {
      const { x, y } = place(node);
      // Start each dot on its own rim, or the path would join the dots with filled lines.
      ctx.moveTo(x + NODE_RADIUS, y);
      ctx.arc(x, y, NODE_RADIUS, 0, Math.PI * 2);
    }
    ctx.fill();

    // The faint pass of the lit part and the labels: this is all that sits under text.
    lightPart(GRAPH_STRONG_ALPHA);
    writeLabels(GRAPH_STRONG_ALPHA);
  };

  const drawStatic = () => {
    offset = { x: 0, y: 0 };
    lit = target ? 1 : 0;
    shownArea = target;
    draw(0, 1, 0);
  };

  const onFrame = ({ now, dt, progress, idle, settle }: MotionFrame) => {
    if (variant !== "full") return;
    const resting = idle > IDLE_STOP_MS;
    const k = followMs > 0 ? 1 - Math.exp(-dt / followMs) : 1;
    // The first frame starts where the page is, so a page opened part-way down is not drawn
    // sorting itself out.
    shown = resting || !started ? progress : shown + (progress - shown) * k;
    started = true;
    // The closer the contact section is to fully in view, the less the graph moves: wandering
    // and the pointer's pull both fade to nothing, so it stops as the section settles.
    calm = 1 - settle;
    const pull = { x: pointer.x * calm, y: pointer.y * calm };
    offset = resting
      ? offset
      : { x: offset.x + (pull.x - offset.x) * k, y: offset.y + (pull.y - offset.y) * k };
    if (target) shownArea = target;
    lit += ((target ? 1 : 0) - lit) * k;
    if (lit < 0.001 && !target) {
      lit = 0;
      shownArea = null;
    }
    // The wandering fades out over the rest window, so the graph settles instead of freezing.
    draw(now, shown, (resting ? 0 : 1 - idle / IDLE_STOP_MS) * calm);
  };

  const onPointer = (event: PointerEvent) => {
    // Only a mouse has a hovering cursor to parallax against: not touch, not a pen.
    if (event.pointerType !== "mouse" || !fineQuery.matches || variant !== "full") return;
    pointer = {
      x: (event.clientX / win.innerWidth - 0.5) * 2 * PARALLAX_PX,
      y: (event.clientY / win.innerHeight - 0.5) * 2 * PARALLAX_PX,
    };
    motion.wake();
  };

  win.addEventListener("pointermove", onPointer as EventListener, { passive: true });
  // The engine wakes its loop on resize, so only the static graph needs drawing again here.
  win.addEventListener("resize", () => {
    resize();
    if (variant === "reduced") drawStatic();
  });
  // The reduced graph holds still, but the text scrolls over it: the open pass must be cleared
  // where the text is now, so it is drawn again. The full variant's loop wakes on scroll anyway.
  if (textBoxes) {
    win.addEventListener(
      "scroll",
      () => {
        if (variant === "reduced") drawStatic();
      },
      { passive: true },
    );
  }
  // A theme switch changes the ink: read it again and draw again (the engine's loop does it in
  // the full variant once woken; the static graph is drawn here).
  schemeQuery.addEventListener("change", () => {
    readTokens();
    if (variant === "reduced") drawStatic();
    else motion.wake();
  });
  readTokens();
  resize();
  // The labels are set in the page's own font, which may arrive after a static draw.
  void win.document.fonts?.ready.then(() => {
    if (variant === "reduced") drawStatic();
  });
  motion.onFrame(onFrame);
  motion.onVariant((next) => {
    variant = next;
    if (next === "reduced") drawStatic();
  });
  return {
    highlight(area) {
      target = area;
      // The reduced graph holds still: the light comes on at once and a redraw shows it.
      if (variant === "reduced") drawStatic();
      else motion.wake();
    },
  };
}
