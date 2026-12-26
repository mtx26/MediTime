import { expect, it } from "vitest";
import { forms, perLine, piecesOf } from "../src/index";

const solid = (count: number) => piecesOf(count, "tablet")!.shapes.at(-1)!.filter((shape) => shape.as === "solid").map((shape) => shape.d);

it("draws what goes in a box of the pillbox: whole pieces, then the part of the last one", () => {
  expect([1, 1.5, 4, 5.5, 6].map((count) => piecesOf(count, "tablet")!.shapes.length)).toEqual([1, 2, 4, 6, 6]);
  // More than fit: one, and the number written next to it.
  expect([6.5, 7, 40].map((count) => piecesOf(count, "tablet"))).toEqual(Array(3).fill({ shapes: [piecesOf(1, "tablet")!.shapes[0]], many: true }));
  expect([1, 2, 4, 5, 6].map(perLine)).toEqual([1, 2, 2, 3, 3]);
});

it("fills the part of a tablet that is taken, and never draws a whole one for it", () => {
  const whole = solid(1);
  for (const part of [0.1, 0.25, 0.33, 0.4, 0.5, 0.67, 0.75, 0.9]) {
    expect(piecesOf(part, "tablet")!.shapes).toHaveLength(1);
    expect(solid(part)).not.toEqual(whole);
    expect(solid(part)[0]).not.toContain("NaN");
  }
  expect(solid(0.5)).toEqual(["M80 41H41A39 39 0 0 0 41 119H80Z"]);
  expect(solid(0.33)[0]).toMatch(/^M53\.5 /);
});

it("has a picture for what is put in a box, and writes the rest", () => {
  expect(forms.filter((form) => piecesOf(1, form))).toEqual(["tablet", "capsule", "sachet", "suppository"]);
  expect(piecesOf(1.5, "capsule")!.shapes[1].some((shape) => shape.as === "solid")).toBe(false);
});
