import { parseCurve, parseDuration } from "../graph/ease";
import { motion } from "../motion/main";
import { countText, hasNumber } from "./count";

const strip = document.querySelector<HTMLElement>("[data-proof]");

if (strip) {
  const figures = [...strip.querySelectorAll<HTMLElement>("[data-count]")]
    // The HTML already holds each final value; this is only what the count lands on.
    .map((el) => ({
      el,
      final: el.textContent ?? "",
      counted: undefined as HTMLElement | undefined,
    }))
    .filter(({ final }) => hasNumber(final));

  // The count reads its duration and curve from the motion tokens, so it holds none of its own.
  const token = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name);
  const duration = parseDuration(token("--duration-stage"));
  const ease = parseCurve(token("--ease-standard").trim());

  let started = false;
  let from: number | undefined;
  let counting = false;

  // Screen readers, find-in-page and copied text keep reading the final value: it stays in the
  // figure as visually hidden text, and only an unselectable aria-hidden copy beside it shows the
  // count. Once the count lands the figure goes back to its plain server-rendered text.
  const show = (progress: number) => {
    for (const figure of figures) {
      if (progress >= 1) {
        if (figure.counted) figure.el.textContent = figure.final;
        figure.counted = undefined;
        continue;
      }
      if (!figure.counted) {
        const kept = document.createElement("span");
        kept.setAttribute("data-count-final", "");
        kept.textContent = figure.final;
        figure.counted = document.createElement("span");
        figure.counted.setAttribute("aria-hidden", "true");
        figure.el.replaceChildren(kept, figure.counted);
      }
      figure.counted.textContent = countText(figure.final, ease(progress));
    }
  };

  // The engine marks an act final when the page loads at or past it (a #hash) and in the reduced
  // variant it removes the held look; either way the strip rests in its final state.
  const isFinal = () => strip.dataset.actState === "final";
  const settle = () => {
    counting = false;
    started = true;
    show(1);
  };

  // The strip counts once it is a little over a third in view, the way the engine's own acts enter.
  const seen = () => {
    const { top, bottom } = strip.getBoundingClientRect();
    return bottom > 0 && top < window.innerHeight * 0.6;
  };

  motion.onVariant((variant) => {
    if (variant === "reduced" || isFinal()) {
      settle();
      return;
    }
    if (!started) show(0);
  });

  // One frame loop: the engine's. Each frame samples progress from its clock and, while counting,
  // wakes the engine so the loop stays alive until the count lands (the frame budget covers it).
  motion.onFrame(({ now }) => {
    if (started && !counting) return;
    if (isFinal()) {
      settle();
      return;
    }
    if (!started) {
      if (!seen()) return;
      // Once per page view: later scrolls, and a switch back to full motion, never replay it.
      started = true;
      counting = true;
      from = now;
      strip.setAttribute("data-proof-run", "");
    }
    const progress = Math.min(1, (now - (from ?? now)) / duration);
    show(progress);
    if (progress >= 1) counting = false;
    else motion.wake();
  });

  // A hash that moves to this strip or past it settles it, as it does every act.
  window.addEventListener("hashchange", () => queueMicrotask(() => isFinal() && settle()));
}
