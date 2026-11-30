import { motion } from "../motion/main";
import { drawProgress, litNodes, nodePositions } from "./draw";

const list = document.querySelector<HTMLElement>("[data-draw]");

// The line and its nodes follow the scroll position, both ways. With script off, with reduced
// motion or on a low-power device nothing here runs and the stylesheet leaves the line drawn.
if (list) {
  const nodes = [...list.querySelectorAll<HTMLElement>(".node")];
  let running = false;
  let queued = false;

  const update = () => {
    queued = false;
    const rect = list.getBoundingClientRect();
    const progress = drawProgress(rect, window.innerHeight);
    list.style.setProperty("--draw", String(progress));
    const positions = nodePositions(
      rect,
      nodes.map((node) => {
        const r = node.getBoundingClientRect();
        return r.top + r.height / 2;
      }),
    );
    const lit = litNodes(progress, positions);
    nodes.forEach((node, i) => {
      node.style.setProperty(
        "--node-mix",
        `${Math.round(Math.min(1, Math.max(0, positions[i])) * 100)}%`,
      );
      node.toggleAttribute("data-lit", lit[i]);
    });
  };

  // One update per frame however many scroll events arrive.
  const schedule = () => {
    if (!running || queued) return;
    queued = true;
    requestAnimationFrame(update);
  };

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
