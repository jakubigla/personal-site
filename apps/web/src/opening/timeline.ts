import { parseDuration } from "../graph/ease";

// The sequence's phases in order. Their lengths come from the --act1-* tokens in tokens.css.
export interface Timings {
  // The old page stands as it is.
  hold: number;
  // The cursor sweeps a selection over the old title.
  select: number;
  // The selection is deleted and the line stays empty.
  delete: number;
  // The new headline is typed.
  type: number;
  // The page tilts back in 3D.
  tilt: number;
  // The tilted page shrinks into a sheet in the dark space.
  shrink: number;
  // The final hero assembles around the sheet.
  assemble: number;
}

const PHASES = ["hold", "select", "delete", "type", "tilt", "shrink", "assemble"] as const;

// A missing or unreadable token reads as 0 ms, which skips that phase: a broken token file ends
// the sequence early instead of leaving a cover over the page.
export function readTimings(token: (name: string) => string): Timings {
  return Object.fromEntries(
    PHASES.map((phase) => [phase, parseDuration(token(`--act1-${phase}`))]),
  ) as unknown as Timings;
}

export const totalMs = (timings: Timings) => PHASES.reduce((sum, phase) => sum + timings[phase], 0);

export interface OpeningState {
  // The line is `before`, then `selected` (highlighted), then the cursor, then `after`.
  before: string;
  selected: string;
  after: string;
  caret: boolean;
  // How far each move has come, 0 to 1.
  tilt: number;
  shrink: number;
  assemble: number;
  done: boolean;
}

const share = (elapsed: number, length: number) =>
  length <= 0 ? 1 : Math.min(1, Math.max(0, elapsed / length));

// What the sequence looks like t milliseconds after it starts. A pure function of time, so the
// engine's frames can drive it and a test can read any moment.
export function stateAt(
  t: number,
  timings: Timings,
  oldTitle: string,
  headline: string,
  ease: (x: number) => number,
): OpeningState {
  const typeFrom = timings.hold + timings.select + timings.delete;
  const tiltFrom = typeFrom + timings.type;
  const shrinkFrom = tiltFrom + timings.tilt;
  const assembleFrom = shrinkFrom + timings.shrink;
  const state: OpeningState = {
    before: "",
    selected: "",
    after: "",
    caret: false,
    tilt: ease(share(t - tiltFrom, timings.tilt)),
    shrink: ease(share(t - shrinkFrom, timings.shrink)),
    assemble: ease(share(t - assembleFrom, timings.assemble)),
    done: t >= totalMs(timings),
  };
  if (t < timings.hold) {
    state.after = oldTitle;
  } else if (t < timings.hold + timings.select) {
    const n = Math.round(oldTitle.length * share(t - timings.hold, timings.select));
    state.selected = oldTitle.slice(0, n);
    state.after = oldTitle.slice(n);
    state.caret = true;
  } else if (t < typeFrom) {
    state.caret = true;
  } else if (t < tiltFrom) {
    state.before = headline.slice(
      0,
      Math.floor(headline.length * share(t - typeFrom, timings.type)),
    );
    state.caret = true;
  } else {
    state.before = headline;
  }
  return state;
}
