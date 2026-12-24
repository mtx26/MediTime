import { expect, it } from "vitest";
import { createFormat, isOlder } from "../src/index";

it("compares versions number by number", () => {
  expect([["1.0.0", "1.0.0"], ["1.9.0", "1.10.0"], ["2.0", "1.9.9"], ["1.4", "1.4.0"], ["1.4", "1.4.1"]].map(([a, b]) => isOlder(a, b))).toEqual([false, true, false, false, true]);
});

it("names a week without formatRange, which phones do not have", () => {
  const name = () => createFormat((key) => key, "fr").weekRange("2026-12-21", "2026-12-27");
  expect(name()).toMatch(/^21.27 décembre$/);
  const { prototype } = Intl.DateTimeFormat;
  const original = Object.getOwnPropertyDescriptor(prototype, "formatRange")!;
  Object.defineProperty(prototype, "formatRange", { value: undefined, configurable: true });
  try { expect(name()).toBe("21 décembre – 27 décembre"); } finally { Object.defineProperty(prototype, "formatRange", original); }
});
