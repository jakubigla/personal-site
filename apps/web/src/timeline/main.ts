import { motion } from "../motion/main";
import { drawProgress, litNodes, nodePositions } from "./draw";

const list = document.querySelector<HTMLElement>("[data-draw]");

// The line and its nodes follow the scroll position, both ways. With script off, with reduced
// motion or on a low-power device nothing here runs and the stylesheet leaves the line drawn.
if (list) {
  const nodes = [...list.querySelectorAll<HTMLElement>(".node")];
  let running = false;
  let queued = false;
  // Out of view the line does no per-frame work: the observer wakes it on the way in and gives
  // it one last update on the way out, so it rests fully drawn or empty.
  let inView = !("IntersectionObserver" in window);

  const update = () => {
    queued = false;
    // Every measurement first, then every write, so a frame costs one layout.
    const rect = list.getBoundingClientRect();
    const centres = nodes.map((node) => {
      const r = node.getBoundingClientRect();
      return r.top + r.height / 2;
    });
    const progress = drawProgress(rect, window.innerHeight);
    const positions = nodePositions(rect, centres);
    const lit = litNodes(progress, positions);
    // A list opened by its link rests drawn (the stylesheet ignores --draw while it is final). It
    // goes back to following the scroll once that changes nothing on screen: out of view, or with
    // the scroll position caught up to a fully drawn line. Any sooner and the line would jump back.
    const offScreen = rect.bottom <= 0 || rect.top >= window.innerHeight;
    if (list.dataset.actState === "final" && (offScreen || progress >= 1)) {
      delete list.dataset.actState;
    }
    list.style.setProperty("--draw", String(progress));
    nodes.forEach((node, i) => {
      node.style.setProperty(
        "--node-mix",
        `${Math.round(Math.min(1, Math.max(0, positions[i])) * 100)}%`,
      );
      node.toggleAttribute("data-lit", lit[i]);
    });
  };

  // One update per frame however many events arrive, and only while it can be seen.
  const schedule = () => {
    if (!running || !inView || queued) return;
    queued = true;
    requestAnimationFrame(update);
  };

  if ("IntersectionObserver" in window) {
    new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      if (running) update();
    }).observe(list);
  }

  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", schedule, { passive: true });
  motion.onVariant((variant) => {
    running = variant === "full";
    if (running) update();
    else {
      list.style.removeProperty("--draw");
      nodes.forEach((node) => {
        node.style.removeProperty("--node-mix");
        node.removeAttribute("data-lit");
      });
    }
  });
}
