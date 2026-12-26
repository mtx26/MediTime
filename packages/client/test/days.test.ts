import { describe, expect, it } from "vitest";
import { addMonths, coveredUntil, monthWeeks, previewDays, today, weekDays } from "../src/days";

const daily = (tabletCount: number, rest = {}) => ({ intervalDays: 1, tabletCount, startDate: null, endDate: null, ...rest });

describe("days", () => {
  it("uses the day of the device, not the one in UTC", () => {
    expect(today(new Date(2026, 11, 24, 0, 5))).toBe("2026-12-24");
    expect(today(new Date(2026, 11, 24, 23, 55))).toBe("2026-12-24");
  });

  it("starts weeks on Monday, across years", () => {
    expect(weekDays("2027-01-03")).toEqual(weekDays("2026-12-28"));
    expect(weekDays("2027-01-03")[0]).toBe("2026-12-28");
  });

  it("covers a month with whole weeks", () => {
    expect(monthWeeks("2026-12-24").map((w) => w[0])).toEqual(["2026-11-30", "2026-12-07", "2026-12-14", "2026-12-21", "2026-12-28"]);
    // Four exact weeks, and a month starting on a Monday.
    expect(monthWeeks("2027-02-10")).toHaveLength(4);
    expect(addMonths("2026-12-24", 1)).toBe("2027-01-01");
    expect(addMonths("2027-01-31", -1)).toBe("2026-12-01");
  });

  it("finds the last day a stock covers", () => {
    expect(coveredUntil({ stock: 3, schedules: [daily(1)] }, "2026-12-24")).toBe("2026-12-26");
    expect(coveredUntil({ stock: 0, schedules: [daily(1)] }, "2026-12-24")).toBe("2026-12-23");
    // One then a half, alternating: 1 + 0.5 + 1 + 0.5.
    const alternating = [daily(1, { intervalDays: 2, startDate: "2026-12-24" }), daily(0.5, { intervalDays: 2, startDate: "2026-12-25" })];
    expect(coveredUntil({ stock: 3, schedules: alternating }, "2026-12-24")).toBe("2026-12-27");
    expect(coveredUntil({ stock: 3, schedules: [daily(1, { endDate: "2026-12-25" })] }, "2026-12-24")).toBeNull();
    // Already short: two evenings of the week before, or an unexplained lack.
    expect(coveredUntil({ stock: -2, schedules: [daily(1)] }, "2026-12-28")).toBe("2026-12-25");
    expect(coveredUntil({ stock: -0.5, schedules: [daily(1)] }, "2026-12-28")).toBe("2026-12-26");
    expect(coveredUntil({ stock: -2, schedules: [] }, "2026-12-28")).toBe("2026-12-27");
    // Ten times 0.1 is not 1 in floating point.
    expect(coveredUntil({ stock: 1, schedules: [daily(0.1)] }, "2026-12-01")).toBe("2026-12-10");
  });
});

it("previews the coming days or the week from its Monday", () => {
  expect(previewDays("next", "2026-12-26")).toEqual(["2026-12-26", "2026-12-27", "2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01"]);
  expect(previewDays("week", "2026-12-26")).toEqual(["2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25", "2026-12-26", "2026-12-27"]);
});
