import { describe, expect, it } from "vitest";
import { dayIn, leftEmpty, pillboxSteps, shortAfterFilling } from "../src/index";

const monday = "2026-12-21";
const intake = (medicineId: string, timeOfDay: "morning" | "noon" | "evening" | "bedtime", date: string, tabletCount = 1, inPillbox = true) => ({ medicineId, timeOfDay, date, tabletCount, name: medicineId, doseMg: null, form: "tablet" as const, inPillbox });

describe("filling the pillbox", () => {
  it("goes through the moments of the day, one medicine at a time", () => {
    const steps = pillboxSteps([intake("a", "evening", monday), intake("a", "morning", monday, 0.5), intake("b", "morning", monday), intake("a", "morning", "2026-12-23", 2)]);
    expect(steps.map((s) => [s.moment, s.name])).toEqual([["morning", "a"], ["morning", "b"], ["evening", "a"]]);
    expect([monday, "2026-12-22", "2026-12-23"].map(steps[0].count)).toEqual([0.5, 0, 2]);
  });

  it("leaves out what does not go in the pillbox, and ends the day at bedtime", () => {
    const steps = pillboxSteps([intake("a", "bedtime", monday), intake("syrup", "morning", monday, 5, false), intake("a", "evening", monday)]);
    expect(steps.map((s) => [s.moment, s.name])).toEqual([["evening", "a"], ["bedtime", "a"]]);
  });

  it("finds the boxes left empty, from the end of the week", () => {
    const week = [monday, "2026-12-27"].flatMap((day) => [intake("a", "morning", day), intake("a", "evening", day, 1.5)]);
    const empty = (missing: number) => leftEmpty(week, missing).map((i) => [i.date.slice(8), i.timeOfDay, i.tabletCount]);
    expect(empty(2)).toEqual([["27", "evening", 1.5], ["27", "morning", 0.5]]);
    expect(empty(3)).toEqual([["27", "evening", 1.5], ["27", "morning", 1], ["21", "evening", 0.5]]);
    expect(empty(0)).toEqual([]);
    expect(empty(-4)).toEqual([]);
  });

  it("tells what is missing, what to buy again, and nothing else", () => {
    const daily = [{ timeOfDay: "morning" as const, tabletCount: 1, intervalDays: 1, startDate: null, endDate: null }];
    const medicine = (id: string, stock: number) => ({ id, stock, boxCapacity: 30, stockAlertThreshold: 5, schedules: daily });
    const medicines = [medicine("missing", 5), medicine("low", 9), medicine("plenty", 60)];
    const short = shortAfterFilling([...medicines.map(({ id, stock }) => ({ id, stock, tablets: 7 })), { id: "deleted", stock: 0, tablets: 7 }], medicines, monday);
    expect(short.map(({ id, left, day }) => [id, left, day])).toEqual([["missing", -2, "2026-12-26"], ["low", 2, "2026-12-29"]]);
  });
});

it("reads a day in an address, and only a day", () => {
  expect(dayIn(monday)).toBe(monday);
  for (const wrong of [null, undefined, "", "demain", "2026-13-45", "2026-12-21x"]) expect(dayIn(wrong)).toBeNull();
});
