import type { Motion, MotionFrame } from "../motion/engine";
import { parseCurve } from "../graph/ease";
import { readTimings, stateAt, totalMs, type OpeningState } from "./timeline";

// Input that skips the sequence: a scroll, a key press or a tap, and the wheel and a mouse press.
export const SKIP_EVENTS = ["wheel", "touchstart", "pointerdown", "keydown", "scroll"] as const;
export const SEEN_KEY = "act1-seen";

export type OpeningHost = Pick<
  Window & typeof globalThis,
  "addEventListener" | "removeEventListener"
> & {
  getComputedStyle(element: Element): Pick<CSSStyleDeclaration, "getPropertyValue">;
  sessionStorage?: Pick<Storage, "setItem">;
  document: {
    documentElement: HTMLElement;
    querySelector(selector: string): Element | null;
  };
};

// The overlay is drawn over the real hero, which paints beneath it as ordinary HTML. This code
// only moves it: the engine's frames carry the time, so there is no loop or observer of its own.
// The head gate decided before first paint whether it plays (html[data-act1="on"]).
export function startOpening(motion: Motion, win: OpeningHost = window) {
  const root = win.document.documentElement;
  const opening = win.document.querySelector("[data-opening]") as HTMLElement | null;
  if (!opening) return;
  if (root.dataset.act1 !== "on") {
    // Nothing plays: the old page must not stay in the document for anyone to read.
    opening.remove();
    return;
  }
  // The variables go on the elements that use them: on the root, each frame would restyle the page.
  const stage = win.document.querySelector("#hero .stage") as HTMLElement | null;
  const part = (name: string) => opening.querySelector(`[data-${name}]`) as HTMLElement;
  const [before, selected, caret, after] = ["before", "selected", "caret", "after"].map(part);
  const oldTitle = after.textContent ?? "";
  const headline = part("headline").textContent ?? "";
  const style = win.getComputedStyle(root);
  const token = (name: string) => style.getPropertyValue(name).trim();
  const timings = readTimings(token);
  const ease = parseCurve(token("--ease-stage"));

  let start: number | null = null;
  let over = false;

  const finish = () => {
    if (over) return;
    over = true;
    for (const type of SKIP_EVENTS) win.removeEventListener(type, finish);
    opening.remove();
    stage?.style.removeProperty("--act1-assemble");
    root.dataset.act1 = "done";
  };

  const write = (el: HTMLElement, text: string) => {
    if (el.textContent !== text) el.textContent = text;
  };
  const paint = (state: OpeningState) => {
    write(before, state.before);
    write(selected, state.selected);
    write(after, state.after);
    caret.hidden = !state.caret;
    opening.style.setProperty("--tilt", String(state.tilt));
    opening.style.setProperty("--shrink", String(state.shrink));
    opening.style.setProperty("--assemble", String(state.assemble));
    stage?.style.setProperty("--act1-assemble", String(state.assemble));
  };

  // The CSS failsafe is for a script that never runs. A script that does run owns the cover from
  // here on: left alone, the failsafe's timer would hide the cover in a tab opened in the
  // background, whose frames only start when it is shown, and the sequence would play unseen.
  // A script that comes after the failsafe already gave way plays nothing and records no visit,
  // so the next visit in this session still gets the sequence.
  if (win.getComputedStyle(opening).getPropertyValue("visibility") === "hidden") {
    finish();
    return;
  }
  opening.style.animation = "none";

  // Passive and never prevented: the page scrolls at the browser's own speed.
  for (const type of SKIP_EVENTS) win.addEventListener(type, finish, { passive: true });
  motion.onVariant((variant) => {
    if (variant === "reduced") finish();
  });
  motion.onFrame(({ now }: MotionFrame) => {
    if (over) return;
    if (start === null) {
      start = now;
      // Once means once: a reload or a return in this session finds it played.
      try {
        win.sessionStorage?.setItem(SEEN_KEY, "1");
      } catch {
        // Storage is blocked: the gate already treats that as seen.
      }
    }
    const state = stateAt(now - start, timings, oldTitle, headline, ease);
    if (state.done || totalMs(timings) === 0) {
      finish();
      return;
    }
    paint(state);
    // The engine rests its loop after a quiet spell; the sequence is its own kind of activity.
    motion.wake();
  });
}
