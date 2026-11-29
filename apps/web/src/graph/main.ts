import { motion } from "../motion/main";
import { startGraph } from "./graph";

const canvas = document.querySelector<HTMLCanvasElement>("canvas[data-constellation]");
if (canvas) startGraph(canvas, motion);
