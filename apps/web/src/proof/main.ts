import { motion } from "../motion/main";
import { COUNT_MS, countText, hasNumber } from "./count";

const strip = document.querySelector<HTMLElement>("[data-proof]");

if (strip) {
  const figures = [...strip.querySelectorAll<HTMLElement>("[data-count]")]
    // The HTML already holds each final value; this is only what the count lands on.
    .map((el) => ({ el, final: el.textContent ?? "" }))
    .filter(({ final }) => hasNumber(final));
  let started = false;
  let frame = 0;
  let observer: IntersectionObserver | undefined;

  const show = (progress: number) => {
    for (const { el, final } of figures) el.textContent = countText(final, progress);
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
