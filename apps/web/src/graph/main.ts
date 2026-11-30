import { motion } from "../motion/main";
import { bindCards } from "./cards";
import { AREA_IDS } from "./data";
import { startGraph, type AreaLabel } from "./graph";

const canvas = document.querySelector<HTMLCanvasElement>("canvas[data-constellation]");
if (canvas) {
  // The content file's labels, handed over by the page: a mistyped id is dropped, not drawn.
  const labels = (JSON.parse(canvas.dataset.areas ?? "[]") as AreaLabel[]).filter((area) =>
    AREA_IDS.includes(area.id),
  );
  bindCards(document, startGraph(canvas, motion, window, labels));
}
