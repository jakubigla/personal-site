import type { Motion, MotionFrame } from "../motion/engine";
import { IDLE_STOP_MS, type Variant } from "../motion/policy";
import { buildScene } from "./scene";

// Pointer parallax in pixels at the screen edge; the layers move by different shares of it.
export const PARALLAX_PX = 6;
// Nothing is drawn more opaque than this, so text over the graph keeps its contrast (see the test).
export const GRAPH_MAX_ALPHA = 0.06;
// Time constant of the easing towards the scroll position and the pointer.
const FOLLOW_MS = 220;
const NODE_RADIUS = 3;

export type Host = Pick<
  Window & typeof globalThis,
  | "matchMedia"
  | "addEventListener"
  | "getComputedStyle"
  | "innerWidth"
  | "innerHeight"
  | "devicePixelRatio"
> & {
  document: { documentElement: HTMLElement };
};

// The engine owns the frame loop, the idle rest, the hidden-tab stop and the variant (reduced
// motion, low power, frame budget); the graph only draws what each frame and variant say.
export function startGraph(canvas: HTMLCanvasElement, motion: Motion, win: Host = window) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const root = win.document.documentElement;
  const fineQuery = win.matchMedia("(pointer: fine)");

  let width = 0;
  let height = 0;
  let shown = 0;
  let pointer = { x: 0, y: 0 };
  let offset = { x: 0, y: 0 };
  let variant: Variant | undefined;

  const colours = () => {
    const style = win.getComputedStyle(root);
    return {
      ink: style.getPropertyValue("--text").trim() || "#888",
      accent: style.getPropertyValue("--accent").trim() || "#888",
    };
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
    const { ink, accent } = colours();
    const scene = buildScene(progress, time, drift);
    ctx.clearRect(0, 0, width, height);
    ctx.lineWidth = 1;
    ctx.strokeStyle = ink;
    ctx.globalAlpha = GRAPH_MAX_ALPHA;
    // Deeper layers move a little more, which reads as depth rather than a sliding sheet.
    const shift = (layer: number) => ({
      x: offset.x * (1 + layer * 0.5),
      y: offset.y * (1 + layer * 0.5),
    });
    const place = (n: { x: number; y: number; layer: number }) => {
      const s = shift(n.layer);
      return { x: n.x * width + s.x, y: n.y * height + s.y };
    };
    // One path per layer, painted once: where edges meet at a hub their alpha does not compound,
    // so the darkest pixel is one edge layer under one node layer, which the contrast test judges.
    ctx.beginPath();
    for (const edge of scene.edges) {
      if (edge.drawn <= 0) continue;
      const from = place(edge.a);
      const to = place(edge.b);
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(from.x + (to.x - from.x) * edge.drawn, from.y + (to.y - from.y) * edge.drawn);
    }
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.beginPath();
    for (const node of scene.nodes) {
      const { x, y } = place(node);
      // Start each dot on its own rim, or the path would join the dots with filled lines.
      ctx.moveTo(x + NODE_RADIUS, y);
      ctx.arc(x, y, NODE_RADIUS, 0, Math.PI * 2);
    }
    ctx.fill();
  };

  const drawStatic = () => {
    offset = { x: 0, y: 0 };
    draw(0, 1, 0);
  };

  const onFrame = ({ now, dt, progress, idle }: MotionFrame) => {
    if (variant !== "full") return;
    const resting = idle > IDLE_STOP_MS;
    const k = 1 - Math.exp(-dt / FOLLOW_MS);
    shown = resting ? progress : shown + (progress - shown) * k;
    offset = resting
      ? offset
      : { x: offset.x + (pointer.x - offset.x) * k, y: offset.y + (pointer.y - offset.y) * k };
    // The wandering fades out over the rest window, so the graph settles instead of freezing.
    draw(now, shown, resting ? 0 : 1 - idle / IDLE_STOP_MS);
  };

  const onPointer = (event: PointerEvent) => {
    // Touch and pen have no hovering cursor to parallax against.
    if (event.pointerType === "touch" || !fineQuery.matches || variant !== "full") return;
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
  resize();
  motion.onFrame(onFrame);
  motion.onVariant((next) => {
    variant = next;
    if (next === "reduced") drawStatic();
  });
}
