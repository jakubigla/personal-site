import {
  actProgress,
  chooseVariant,
  createFrameMonitor,
  IDLE_STOP_MS,
  pageProgress,
  SETTLED_FROM,
  settleProgress,
  slideVector,
  type Variant,
} from "./policy";

const FINAL = "final";

export interface MotionFrame {
  now: number;
  // Milliseconds since the previous frame of this run; 0 on a run's first frame.
  dt: number;
  // How far the page is scrolled, 0 at the top to 1 at the bottom.
  progress: number;
  // Milliseconds since the last input; past IDLE_STOP_MS this is the run's last frame.
  idle: number;
  // How much of the closing section, marked data-settle, is in view: 0 not at all, 1 all of it.
  settle: number;
}

// What the engine publishes, so other renderers share its one frame loop and variant decision.
export interface Motion {
  // Called on every frame of the loop, the resting frame included.
  onFrame(fn: (frame: MotionFrame) => void): void;
  // Called with the current variant at once, then on every switch.
  onVariant(fn: (variant: Variant) => void): void;
  // Restarts the idle clock for input the engine does not listen to itself, such as a pointer.
  wake(): void;
}

// One engine drives every act, marked data-act in the page. Where the browser has native
// scroll-driven animation the stylesheet animates and this code only watches frame time;
// elsewhere an observer and a frame loop write each visible act's progress into a CSS variable.
// It listens passively and never prevents default, so scrolling stays at native speed. The frame
// loop runs only while there is input to follow and rests IDLE_STOP_MS after the last of it.
// It runs on a page with no acts too: the variant and the loop also drive the graph.
export function startEngine(win: Window & typeof globalThis = window): Motion {
  const doc = win.document;
  const root = doc.documentElement;
  const acts = [...doc.querySelectorAll<HTMLElement>("[data-act]")];
  // Each act's slide direction moves from its data attributes into CSS variables here, once.
  for (const act of acts) {
    const { dx, dy } = slideVector(act.dataset);
    if (dx !== undefined) act.style.setProperty("--act-dx", dx);
    if (dy !== undefined) act.style.setProperty("--act-dy", dy);
  }
  // What rests in its final state when a link opens the page at a section: the acts, the drawn
  // timeline line and the section reveals.
  const finalists = [
    ...doc.querySelectorAll<HTMLElement>("[data-act], [data-draw], [data-reveal]"),
  ];
  const closing = doc.querySelector<HTMLElement>("[data-settle]");

  const native = win.CSS?.supports?.("animation-timeline: view()") ?? false;
  const reducedQuery = win.matchMedia("(prefers-reduced-motion: reduce)");
  const monitor = createFrameMonitor();
  const visible = new Set<HTMLElement>();
  let variant: Variant | undefined;
  // Once the frame monitor trips the visit stays reduced (NFR-006), whatever the media query says.
  let slow = false;
  let frame = 0;
  // True while the frame listeners run: one that wakes the loop (the opening does, every frame,
  // for as long as it plays) must not start a second loop beside the one already running.
  let ticking = false;
  // Measured in frame timestamps, not performance.now(), so one clock judges both ends of the gap.
  let activeSince: number | null = null;
  let woken = false;
  let observer: IntersectionObserver | undefined;
  let last: number | null = null;
  const frameListeners: ((frame: MotionFrame) => void)[] = [];
  const variantListeners: ((variant: Variant) => void)[] = [];

  const setProgress = (act: HTMLElement) => {
    act.style.setProperty(
      "--act-progress",
      String(actProgress(act.getBoundingClientRect(), win.innerHeight)),
    );
  };

  // The closing section's share in view; html[data-settled] marks it fully in view for the
  // stylesheet, with or without a frame loop.
  const measureSettle = () => {
    const share = closing ? settleProgress(closing.getBoundingClientRect(), win.innerHeight) : 0;
    if (share >= SETTLED_FROM) root.dataset.settled = "true";
    else delete root.dataset.settled;
    return share;
  };

  const stopLoop = () => {
    if (frame) win.cancelAnimationFrame(frame);
    frame = 0;
    activeSince = null;
    last = null;
    // A resting gap is not a slow frame: the next run starts a fresh window.
    monitor.reset();
  };

  const tick = (now: number) => {
    frame = 0;
    if (monitor.frame(now)) {
      slow = true;
      setVariant("reduced");
      return;
    }
    // Input can carry the page past an act between two observer reports (the End key, a dragged
    // scrollbar), leaving it unseen at progress 0. So the first frame after input judges every
    // act; the frames that follow only the ones in view.
    if (!native) (woken ? acts : visible).forEach(setProgress);
    if (woken || activeSince === null) {
      activeSince = now;
      woken = false;
    }
    const idle = now - activeSince;
    const published: MotionFrame = {
      now,
      dt: last === null ? 0 : now - last,
      progress: pageProgress(win.scrollY, root.scrollHeight, win.innerHeight),
      idle,
      settle: measureSettle(),
    };
    last = now;
    ticking = true;
    try {
      frameListeners.forEach((fn) => fn(published));
    } finally {
      ticking = false;
    }
    // A listener that woke the loop keeps it running: that is input as far as resting goes.
    if (idle > IDLE_STOP_MS && !woken) {
      stopLoop();
      return;
    }
    frame = win.requestAnimationFrame(tick);
  };

  const startLoop = () => {
    if (!frame && !ticking && variant === "full" && !doc.hidden)
      frame = win.requestAnimationFrame(tick);
  };

  // Any input that can move an act restarts the idle clock and, if it was resting, the loop.
  const wake = () => {
    woken = true;
    startLoop();
  };

  const observe = () => {
    if (native || observer) return;
    observer = new win.IntersectionObserver((entries) => {
      for (const { target, isIntersecting } of entries) {
        const act = target as HTMLElement;
        if (isIntersecting) {
          visible.add(act);
          wake();
        } else {
          visible.delete(act);
          setProgress(act);
        }
      }
    });
    acts.forEach((act) => observer?.observe(act));
  };

  function setVariant(next: Variant) {
    if (next === variant) return;
    variant = next;
    stopLoop();
    if (next === "reduced") {
      root.dataset.motion = next;
      observer?.disconnect();
      observer = undefined;
      visible.clear();
      acts.forEach((act) => act.style.removeProperty("--act-progress"));
      variantListeners.forEach((fn) => fn(next));
      return;
    }
    // Set the observer and first progress up before the attributes that hide acts until they
    // are driven, so a failure here leaves every act in its final, visible state.
    observe();
    if (!native) acts.forEach(setProgress);
    root.dataset.motion = next;
    root.dataset.driver = native ? "native" : "js";
    variantListeners.forEach((fn) => fn(next));
    wake();
  }

  // A malformed escape such as #%E0%A4%A is not a section: fall back to the raw text.
  const idFromHash = (hash: string) => {
    const raw = hash.slice(1);
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  };

  // Everything at or before the target has been "scrolled through", so it rests in its final state.
  const settleAt = (hash: string) => {
    const target = hash.length > 1 ? doc.getElementById(idFromHash(hash)) : null;
    if (!target) return;
    for (const act of finalists) {
      const before = act.compareDocumentPosition(target) & Node.DOCUMENT_POSITION_FOLLOWING;
      if (before || target.contains(act) || act.contains(target)) act.dataset.actState = FINAL;
    }
    target.scrollIntoView();
    measureSettle();
  };

  // A page that opens already settled must not play the settling fade: styles flagged by
  // data-arriving skip their transitions while the first state is computed, and the forced
  // style flush makes that state the starting point before the flag comes off.
  root.dataset.arriving = "true";
  settleAt(win.location.hash);
  win.getComputedStyle(root).getPropertyValue("color");
  void root.offsetHeight;
  delete root.dataset.arriving;
  win.addEventListener("hashchange", () => settleAt(win.location.hash));
  reducedQuery.addEventListener("change", () => refresh());
  doc.addEventListener("visibilitychange", () => (doc.hidden ? stopLoop() : wake()));
  win.addEventListener(
    "scroll",
    () => {
      measureSettle();
      wake();
    },
    { passive: true },
  );
  win.addEventListener("resize", wake, { passive: true });

  function refresh() {
    const nav = win.navigator as Navigator & { deviceMemory?: number };
    // Without native timelines the observer is the only driver: no observer, no full motion.
    const canDrive = native || "IntersectionObserver" in win;
    setVariant(
      slow || !canDrive
        ? "reduced"
        : chooseVariant({
            reducedMotion: reducedQuery.matches,
            cores: nav.hardwareConcurrency,
            memoryGb: nav.deviceMemory,
          }),
    );
  }
  refresh();
  measureSettle();

  return {
    onFrame: (fn) => frameListeners.push(fn),
    onVariant: (fn) => {
      variantListeners.push(fn);
      if (variant) fn(variant);
    },
    wake,
  };
}
