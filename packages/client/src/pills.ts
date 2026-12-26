import type { Form } from "./medicine";

/**
 * What is put in one box of the pillbox, as shapes to draw in a square of 160: whole pieces,
 * then the part of the last one. The site and the application draw the same ones.
 */

/** `solid` and `faint` are filled, the second one lightly; `line` and `score` are strokes, of the colour of the piece and of what is under it. */
export type Shape = { as: "solid" | "faint" | "line" | "score"; d: string };
/** The pieces to draw; null for a form that has no picture, whose quantity is written with its unit. */
export type Pieces = { shapes: Shape[][]; /** More than fit in the box: one is drawn, for all. */ many: boolean } | null;

// A tablet and a capsule lie from 2 to 158, 78 high, round at both ends, before `tilt`.
const left = 2, right = 158, middle = 80, radius = 39;
export const tilt = "rotate(-45 80 80)";
const body = `M41 41H119A39 39 0 0 1 119 119H41A39 39 0 0 1 41 41Z`;

/** The part of a tablet from its left end, cut across at `x`. */
function until(x: number) {
  const half = (centre: number) => Math.sqrt(Math.max(0, radius ** 2 - (x - centre) ** 2));
  if (x <= 41) return `M${x} ${middle - half(41)}A39 39 0 0 0 ${x} ${middle + half(41)}Z`;
  if (x <= 119) return `M${x} 41H41A39 39 0 0 0 41 119H${x}Z`;
  return `M${x} ${middle - half(119)}A39 39 0 0 0 119 41H41A39 39 0 0 0 41 119H119A39 39 0 0 0 ${x} ${middle + half(119)}Z`;
}

const cross = "M20 80H140M80 50V110";
const thirds = "M54 50V110M106 50V110";
/** Quarters lie on each side of the line along the tablet, everything else is cut across. */
function tablet(part: number): Shape[] {
  const score: Shape = { as: "score", d: part === 0.33 || part === 0.67 ? thirds : cross };
  if (part === 1) return [{ as: "solid", d: body }, score];
  const filled = part === 0.25 ? "M80 80H2A39 39 0 0 0 41 119H80Z"
    : part === 0.75 ? "M80 80H158A39 39 0 0 0 119 41H41A39 39 0 0 0 41 119H80Z"
    : until(Math.round((left + (right - left) * part) * 10) / 10);
  // A part no line of a tablet marks (0.4) is shown for its size alone.
  return [{ as: "faint", d: body }, { as: "solid", d: filled }, ...([0.25, 0.33, 0.5, 0.67, 0.75].includes(part) ? [score] : [])];
}

const drawings: Partial<Record<Form, Shape[]>> = {
  capsule: [{ as: "solid", d: "M80 41H41A39 39 0 0 0 41 119H80Z" }, { as: "line", d: "M80 46H119A34 34 0 0 1 119 114H80Z" }],
  sachet: [{ as: "faint", d: "M38 14H122V146H38Z" }, { as: "solid", d: "M38 14H122V44H38Z" }, { as: "line", d: "M38 14H122V146H38Z" }, { as: "score", d: "M48 29H112" }],
  suppository: [{ as: "solid", d: "M80 10C106 26 118 52 114 80C111 104 106 124 102 138C99 150 61 150 58 138C54 124 49 104 46 80C42 52 54 26 80 10Z" }],
};
const tilted: readonly Form[] = ["tablet", "capsule"];
export const isTilted = (form: Form) => tilted.includes(form);

export function piecesOf(count: number, form: Form): Pieces {
  const whole = Math.floor(count + 1e-6), part = Math.max(0, Math.round((count - whole) * 100) / 100);
  const one = form === "tablet" ? tablet(1) : drawings[form];
  if (!one) return null;
  // Only a tablet is cut: of the others, a part is shown as a lighter piece.
  const last = !part ? [] : [form === "tablet" ? tablet(part) : one.map((shape): Shape => (shape.as === "solid" ? { ...shape, as: "faint" } : shape))];
  const shapes = [...Array.from({ length: Math.min(whole, 7) }, () => one), ...last];
  return shapes.length > 6 ? { shapes: [one], many: true } : { shapes, many: false };
}
/** Side by side, how many of them on a line. */
export const perLine = (pieces: number) => (pieces === 1 ? 1 : pieces <= 4 ? 2 : 3);
