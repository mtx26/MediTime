import { expect, test } from "vitest";
import { amountIn, textsIn } from "../src/texts.js";
import { reorderDates, reorderFeed } from "../src/domain/forecast.js";

const daily = [{ timeOfDay: "morning" as const, intervalDays: 1, tabletCount: 1, startDate: null, endDate: null }];

test("in daily mode a reminder falls on the day the stock reaches the threshold, then a box is assumed bought", () => {
  const dates = reorderDates({ stock: 10, stockAlertThreshold: 5, boxCapacity: 30, schedules: daily }, "2026-06-01", "daily", { horizonDays: 60 });
  // 10 → 5 after five days (June 5); +30 = 35 → 5 after thirty more days (July 5).
  expect(dates).toEqual([{ date: "2026-06-05", stock: 5 }, { date: "2026-07-05", stock: 5 }]);
});

test("in pillbox mode the reminder falls on the Monday of the pillbox that crosses the threshold", () => {
  const dates = reorderDates({ stock: 20, stockAlertThreshold: 7, boxCapacity: 28, schedules: daily }, "2026-06-03", "pillbox", { horizonDays: 28 });
  // Weeks of June 1 (20 → 13) and June 8 (13 → 6, reminder, +28 = 34), June 15 (27), June 22 (20).
  expect(dates).toEqual([{ date: "2026-06-08", stock: 6 }]);
});

test("a forecast always ends: no schedule, unknown box size, box smaller than the consumption", () => {
  expect(reorderDates({ stock: 10, stockAlertThreshold: 5, boxCapacity: 30, schedules: [] }, "2026-06-01", "daily")).toEqual([]);
  expect(reorderDates({ stock: 1, stockAlertThreshold: 5, boxCapacity: 0, schedules: daily }, "2026-06-01", "daily")).toHaveLength(1);
  expect(reorderDates({ stock: 0, stockAlertThreshold: 50, boxCapacity: 5, schedules: daily }, "2026-06-01", "daily")).toHaveLength(1);
});

test("a week already prepared is not taken twice, and a stock already low is to buy today", () => {
  const medicine = { stock: 14, stockAlertThreshold: 7, boxCapacity: 28, schedules: daily };
  const options = { horizonDays: 14 };
  expect(reorderDates(medicine, "2026-06-03", "pillbox", options)).toEqual([{ date: "2026-06-03", stock: 7 }]);
  expect(reorderDates(medicine, "2026-06-03", "pillbox", { ...options, prepared: true })).toEqual([{ date: "2026-06-08", stock: 7 }]);
  expect(reorderDates({ ...medicine, stock: 7 }, "2026-06-03", "pillbox", { ...options, prepared: true })).toEqual([{ date: "2026-06-03", stock: 7 }]);
});

test("nothing to buy when the stock covers the rest of the treatment", () => {
  const ending = [{ ...daily[0], endDate: "2026-06-05" }];
  expect(reorderDates({ stock: 5, stockAlertThreshold: 5, boxCapacity: 30, schedules: ending }, "2026-06-01", "daily")).toEqual([]);
  expect(reorderDates({ stock: 3, stockAlertThreshold: 5, boxCapacity: 30, schedules: ending }, "2026-06-01", "daily")).toEqual([{ date: "2026-06-01", stock: 2 }]);
});

test("the feed is valid iCalendar text and escapes names", () => {
  const feed = reorderFeed({ id: "c1", name: "Mum; home, upstairs" }, [
    { id: "m1", name: "Vitamin D, 1000", form: "syrup", doseMg: 500, stockAlertThreshold: 5, boxCapacity: 30, forecast: [{ date: "2026-12-31", stock: 4.5 }] },
  ], new Date("2026-06-01T10:20:30Z"), textsIn("en"), (count, form) => amountIn("en", count, form));
  expect(feed.endsWith("END:VCALENDAR\r\n")).toBe(true);
  expect(feed.split("\r\n")).toEqual(expect.arrayContaining([
    "X-WR-CALNAME:Mum\\; home\\, upstairs", "UID:m1-20261231@meditime", "DTSTAMP:20260601T102030Z",
    "DTSTART;VALUE=DATE:20261231", "DTEND;VALUE=DATE:20270101", "SUMMARY:💊 Buy again: Vitamin D\\, 1000 (500 mg)",
    "DESCRIPTION:Mum\\; home\\, upstairs. Left that day: 4.5 ml",
  ]));
});

test("a name cannot inject lines into the feed", () => {
  const feed = reorderFeed({ id: "c1", name: "A\rX-EVIL:1\r\nB\nC\u0000D" }, [], new Date("2026-06-01T10:20:30Z"), textsIn("en"));
  expect(feed.split("\r\n")).toContain("X-WR-CALNAME:A\\nX-EVIL:1\\nB\\nCD");
  expect(feed.split("\r\n").some((line) => line.startsWith("X-EVIL"))).toBe(false);
});

test("a quantity says its unit in each language, tablets none", () => {
  expect(amountIn("fr", 4.5, "tablet")).toBe("4,5");
  expect([1, 2].map((count) => amountIn("fr", count, "inhaler"))).toEqual(["1 bouffée", "2 bouffées"]);
  expect([1, 3, 5].map((count) => amountIn("ru", count, "drops"))).toEqual(["1 капля", "3 капли", "5 капель"]);
  expect(amountIn("ja", 2, "sachet")).toBe("2包");
});
