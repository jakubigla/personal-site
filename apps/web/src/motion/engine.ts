import {
  actProgress,
  chooseVariant,
  createFrameMonitor,
  IDLE_STOP_MS,
  type Variant,
} from "./policy";

const FINAL = "final";

// One engine drives every act, marked data-act in the page. Where the browser has native
// scroll-driven animation the stylesheet animates and this code only watches frame time;
// elsewhere an observer and a frame loop write each visible act's progress into a CSS variable.
// It listens passively and never prevents default, so scrolling stays at native speed. The frame
// loop runs only while there is input to follow and rests IDLE_STOP_MS after the last of it.
export function startEngine(win: Window & typeof globalThis = window) {
  const doc = win.document;
  const root = doc.documentElement;
  const acts = [...doc.querySelectorAll<HTMLElement>("[data-act]")];
  if (acts.length === 0) return;

  const native = win.CSS?.supports?.("animation-timeline: view()") ?? false;
  const reducedQuery = win.matchMedia("(prefers-reduced-motion: reduce)");
  const monitor = createFrameMonitor();
  const visible = new Set<HTMLElement>();
  let variant: Variant | undefined;
  // Once the frame monitor trips the visit stays reduced (NFR-006), whatever the media query says.
  let slow = false;
  let frame = 0;
  // Measured in frame timestamps, not performance.now(), so one clock judges both ends of the gap.
  let activeSince: number | null = null;
  let woken = false;
  let observer: IntersectionObserver | undefined;

  const setProgress = (act: HTMLElement) => {
    act.style.setProperty(
      "--act-progress",
      String(actProgress(act.getBoundingClientRect(), win.innerHeight)),
    );
  };

  const stopLoop = () => {
    if (frame) win.cancelAnimationFrame(frame);
    frame = 0;
    activeSince = null;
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
    if (!native) visible.forEach(setProgress);
    if (woken || activeSince === null) {
      activeSince = now;
      woken = false;
    }
    if (now - activeSince > IDLE_STOP_MS) {
      stopLoop();
      return;
    }
    frame = win.requestAnimationFrame(tick);
  };

  const startLoop = () => {
    if (!frame && variant === "full" && !doc.hidden) frame = win.requestAnimationFrame(tick);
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
      return;
    }
    // Set the observer and first progress up before the attributes that hide acts until they
    // are driven, so a failure here leaves every act in its final, visible state.
    observe();
    if (!native) acts.forEach(setProgress);
    root.dataset.motion = next;
    root.dataset.driver = native ? "native" : "js";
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
    for (const act of acts) {
      const before = act.compareDocumentPosition(target) & Node.DOCUMENT_POSITION_FOLLOWING;
      if (before || target.contains(act) || act.contains(target)) act.dataset.actState = FINAL;
    }
    target.scrollIntoView();
  };

  settleAt(win.location.hash);
  win.addEventListener("hashchange", () => settleAt(win.location.hash));
  reducedQuery.addEventListener("change", () => refresh());
  doc.addEventListener("visibilitychange", () => (doc.hidden ? stopLoop() : wake()));
  win.addEventListener("scroll", wake, { passive: true });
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
}
