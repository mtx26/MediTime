import { expect, test } from "vitest";
import { limiter } from "../src/limiter.js";

test("each key has its own window, and gets room again as it slides", () => {
  const allow = limiter(2, 1000);
  expect([allow("a", 0), allow("a", 500), allow("a", 900), allow("b", 900)]).toEqual([true, true, false, true]);
  expect([allow("a", 1000), allow("a", 1100), allow("a", 1500)]).toEqual([true, false, true]);
});
