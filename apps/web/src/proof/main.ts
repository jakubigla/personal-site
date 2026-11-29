import { motion } from "../motion/main";
import { COUNT_MS, countText, hasNumber } from "./count";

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
  let started = false;
  let frame = 0;
  let observer: IntersectionObserver | undefined;

  // Screen readers, find-in-page and copied text keep reading the final value: it stays in the
  // figure as visually hidden text, and only an aria-hidden copy beside it shows the count.
  const show = (progress: number) => {
    for (const figure of figures) {
      if (!figure.counted) {
        if (progress >= 1) continue;
        const kept = document.createElement("span");
        kept.setAttribute("data-count-final", "");
        kept.textContent = figure.final;
        figure.counted = document.createElement("span");
        figure.counted.setAttribute("aria-hidden", "true");
        figure.el.replaceChildren(kept, figure.counted);
      }
      figure.counted.textContent = countText(figure.final, progress);
    }
  };

  const settle = () => {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    show(1);
  };

  const run = () => {
    // Once per page view: later scrolls, and a switch back to full motion, never replay it.
    started = true;
    observer?.disconnect();
    strip.setAttribute("data-proof-run", "");
    let from: number | undefined;
    const step = (now: number) => {
      from ??= now;
      const progress = Math.min(1, (now - from) / COUNT_MS);
      show(progress);
      frame = progress < 1 ? requestAnimationFrame(step) : 0;
    };
    frame = requestAnimationFrame(step);
  };

  motion.onVariant((variant) => {
    if (variant === "reduced") {
      observer?.disconnect();
      observer = undefined;
      settle();
      // The bar and panels rest in their final state under the reduced variant's own styles.
      return;
    }
    if (started) return;
    show(0);
    observer = new IntersectionObserver(
      (entries) => entries.some((entry) => entry.isIntersecting) && run(),
      { threshold: 0.4 },
    );
    observer.observe(strip);
  });
}
