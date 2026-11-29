import { buildScene } from "./scene";

// The graph eases to rest this long after the last scroll or pointer input, then queues no more frames.
export const REST_MS = 2000;
// Pointer parallax in pixels at the screen edge; the layers move by different shares of it.
export const PARALLAX_PX = 6;
// Nothing is drawn more opaque than this, so text over the graph keeps its contrast (see the test).
export const GRAPH_MAX_ALPHA = 0.06;
// Time constant of the easing towards the scroll position and the pointer.
const FOLLOW_MS = 220;
const NODE_RADIUS = 3;

export type Host = Pick<
  Window & typeof globalThis,
  | "MutationObserver"
  | "requestAnimationFrame"
  | "cancelAnimationFrame"
  | "matchMedia"
  | "addEventListener"
  | "getComputedStyle"
  | "innerWidth"
  | "innerHeight"
  | "scrollY"
  | "devicePixelRatio"
> & {
  document: Pick<Document, "hidden" | "addEventListener"> & {
    documentElement: HTMLElement;
  };
};

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

export function startGraph(canvas: HTMLCanvasElement, win: Host = window) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const doc = win.document;
  const root = doc.documentElement;
  const reducedQuery = win.matchMedia("(prefers-reduced-motion: reduce)");
  const fineQuery = win.matchMedia("(pointer: fine)");

  let frame = 0;
  let width = 0;
  let height = 0;
  let target = 0;
  let shown = 0;
  let pointer = { x: 0, y: 0 };
  let offset = { x: 0, y: 0 };
  let last: number | null = null;
  let activeSince: number | null = null;
  let woken = false;

  // The engine switches the page to reduced on a slow device, so both signals count.
  const reduced = () => reducedQuery.matches || root.dataset.motion === "reduced";

  const scrollProgress = () => {
    const room = root.scrollHeight - win.innerHeight;
    return room > 0 ? clamp01(win.scrollY / room) : 0;
  };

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

  const stop = () => {
    if (frame) win.cancelAnimationFrame(frame);
    frame = 0;
    last = null;
    activeSince = null;
  };

  const tick = (now: number) => {
    frame = 0;
    const dt = last === null ? 16 : now - last;
    last = now;
    if (woken || activeSince === null) {
      activeSince = now;
      woken = false;
    }
    const idle = now - activeSince;
    const resting = idle >= REST_MS;
    const k = 1 - Math.exp(-dt / FOLLOW_MS);
    target = scrollProgress();
    shown = resting ? target : shown + (target - shown) * k;
    offset = resting
      ? offset
      : { x: offset.x + (pointer.x - offset.x) * k, y: offset.y + (pointer.y - offset.y) * k };
    // The wandering fades out over the rest window, so the graph settles instead of freezing.
    draw(now, shown, resting ? 0 : 1 - idle / REST_MS);
    if (resting) {
      stop();
      return;
    }
    frame = win.requestAnimationFrame(tick);
  };

  const wake = () => {
    if (reduced()) return;
    woken = true;
    if (!frame && !doc.hidden) frame = win.requestAnimationFrame(tick);
  };

  const apply = () => {
    stop();
    if (reduced()) drawStatic();
    else wake();
  };

  const onPointer = (event: PointerEvent) => {
    // Touch and pen have no hovering cursor to parallax against.
    if (event.pointerType === "touch" || !fineQuery.matches || reduced()) return;
    pointer = {
      x: (event.clientX / win.innerWidth - 0.5) * 2 * PARALLAX_PX,
      y: (event.clientY / win.innerHeight - 0.5) * 2 * PARALLAX_PX,
    };
    wake();
  };

  win.addEventListener("scroll", wake, { passive: true });
  win.addEventListener("pointermove", onPointer as EventListener, { passive: true });
  win.addEventListener("resize", () => {
    resize();
    apply();
  });
  doc.addEventListener("visibilitychange", () => (doc.hidden ? stop() : apply()));
  reducedQuery.addEventListener("change", apply);
  // The engine sets data-motion after this script may already have run.
  new win.MutationObserver(apply).observe(root, {
    attributes: true,
    attributeFilter: ["data-motion"],
  });
  resize();
  apply();
}
