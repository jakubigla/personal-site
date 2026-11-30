// Starting values from ADR-0006; kept as named constants so the design gate can retune them.
export const LOW_CORES = 4;
export const LOW_MEMORY_GB = 2;
export const FRAME_BUDGET_MS = 25;
export const FRAME_WINDOW_MS = 1000;
// The frame loop rests this long after the last scroll or resize, so an idle page runs no callbacks.
export const IDLE_STOP_MS = 2000;
// Share of its own height an act travels while it enters, matching the native ranges in motion.css
// and on the demo marker,
// so an act at the very end of the page still reaches its final state.
export const ENTRY_SHARE = 0.8;

export type Variant = "full" | "reduced";

export interface Capability {
  reducedMotion: boolean;
  // Absent where the browser does not expose them; only what is reported is judged.
  cores?: number;
  memoryGb?: number;
}

export function chooseVariant({ reducedMotion, cores, memoryGb }: Capability): Variant {
  if (reducedMotion) return "reduced";
  if (cores !== undefined && cores <= LOW_CORES) return "reduced";
  if (memoryGb !== undefined && memoryGb <= LOW_MEMORY_GB) return "reduced";
  return "full";
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};

// Feed it one timestamp per animation frame. It judges each full window by its median frame
// time, so a few long frames (a GC pause, a tab switch) do not trip it.
export function createFrameMonitor() {
  let last: number | null = null;
  let windowStart: number | null = null;
  let deltas: number[] = [];

  const reset = () => {
    last = null;
    windowStart = null;
    deltas = [];
  };

  const frame = (now: number): boolean => {
    if (last === null) {
      last = now;
      windowStart = now;
      return false;
    }
    deltas.push(now - last);
    last = now;
    if (now - (windowStart ?? now) < FRAME_WINDOW_MS) return false;
    const slow = median(deltas) > FRAME_BUDGET_MS;
    windowStart = now;
    deltas = [];
    return slow;
  };

  return { frame, reset };
}

// 0 while the act is below the viewport, 1 once it has entered ENTRY_SHARE of its height.
export function actProgress(rect: { top: number; height: number }, viewportHeight: number) {
  const travelled = (viewportHeight - rect.top) / (rect.height * ENTRY_SHARE);
  return Math.min(1, Math.max(0, travelled));
}

// 0 at the top of the page, 1 at the bottom; a page that does not scroll stays at 0.
export function pageProgress(scrollY: number, scrollHeight: number, viewportHeight: number) {
  const room = scrollHeight - viewportHeight;
  return room > 0 ? Math.min(1, Math.max(0, scrollY / room)) : 0;
}

// 0 while the element is below the viewport, 1 once all of it is in view. The page's closing
// section uses it, so a page that ends with it reaches 1 at the bottom.
export function settleProgress(rect: { top: number; height: number }, viewportHeight: number) {
  if (rect.height <= 0) return 0;
  return Math.min(1, Math.max(0, (viewportHeight - rect.top) / rect.height));
}

// Below this the section counts as not yet settled: a rounding error at the page's end must not
// leave the page one pixel short of calm.
export const SETTLED_FROM = 0.999;

// An act's slide direction, read from its data-act-dx / data-act-dy attributes. The CSP forbids
// style attributes (ADR-0004), so the page carries the direction as data and the engine sets it
// through the CSSOM, which the policy allows. Anything but a finite number is left out, so the
// stylesheet's default (straight up) applies.
export function slideVector(data: { actDx?: string; actDy?: string }): {
  dx?: string;
  dy?: string;
} {
  const finite = (value?: string) =>
    value !== undefined && value.trim() !== "" && Number.isFinite(Number(value))
      ? String(Number(value))
      : undefined;
  return { dx: finite(data.actDx), dy: finite(data.actDy) };
}
