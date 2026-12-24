import { expect, test } from "vitest";
import { addDays, isDue, type Schedule, tabletsDue, weekStart } from "../src/domain/schedule.js";

const schedule = (over: Partial<Schedule> = {}): Schedule => ({
  timeOfDay: "morning", intervalDays: 1, tabletCount: 1, startDate: null, endDate: null, ...over,
});

test("a schedule without a start is due every day until its end", () => {
  expect(isDue(schedule(), "2026-03-10")).toBe(true);
  expect(isDue(schedule({ endDate: "2026-03-10" }), "2026-03-10")).toBe(true);
  expect(isDue(schedule({ endDate: "2026-03-10" }), "2026-03-11")).toBe(false);
});

test("a schedule is due every intervalDays days from its start, never before", () => {
  const everyThree = schedule({ startDate: "2026-03-01", intervalDays: 3 });
  expect(["2026-02-28", "2026-03-01", "2026-03-02", "2026-03-04", "2026-03-07"].map((d) => isDue(everyThree, d)))
    .toEqual([false, true, false, true, true]);
});

test("intervals stay aligned across a daylight-saving change and a leap day", () => {
  // Europe switches to summer time on 2026-03-29; 2028-02-29 exists.
  expect(isDue(schedule({ startDate: "2026-03-28", intervalDays: 2 }), "2026-03-30")).toBe(true);
  expect(isDue(schedule({ startDate: "2028-02-28", intervalDays: 2 }), "2028-03-01")).toBe(true);
  expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
});

test("weeks start on Monday", () => {
  expect(["2026-06-01", "2026-06-03", "2026-06-07", "2026-06-08"].map(weekStart))
    .toEqual(["2026-06-01", "2026-06-01", "2026-06-01", "2026-06-08"]);
});

test("tablets due over a week add up exactly, half tablets included", () => {
  const schedules = [
    schedule({ tabletCount: 0.5 }),
    schedule({ timeOfDay: "evening", tabletCount: 0.1 }),
    schedule({ timeOfDay: "noon", tabletCount: 2, intervalDays: 7, startDate: "2026-06-03" }),
  ];
  expect(tabletsDue(schedules, "2026-06-01", 7)).toBe(6.2);
  expect(tabletsDue(schedules, "2026-06-01", 7, ["evening"])).toBe(0.7);
  expect(tabletsDue(schedules, "2026-06-01", 1, ["noon"])).toBe(0);
  expect(tabletsDue([], "2026-06-01", 7)).toBe(0);
});
