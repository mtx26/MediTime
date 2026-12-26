import { describe, expect, it } from "vitest";
import { createFormat, defaultMomentTimes, intakesTimeline, type Medicine, type TimeOfDay } from "../src";

const t = (key: string) => key;
const format = createFormat(t, "fr");
const medicine = (name: string, ...intakes: [TimeOfDay, number, string?][]) => ({
  name, form: "tablet", schedules: intakes.map(([timeOfDay, tabletCount, startDate]) => ({ timeOfDay, tabletCount, intervalDays: startDate ? 2 : 1, startDate: startDate ?? null, endDate: null })),
}) as unknown as Medicine;
const timeline = (medicines: Medicine[], now: Date, times = defaultMomentTimes) => intakesTimeline({ name: "Mamie" }, medicines, times, t, format, now);
const noonOf26 = new Date(2026, 11, 26, 12, 30);

describe("what the widget shows next", () => {
  const daily = [medicine("A", ["morning", 1], ["evening", 0.5]), medicine("B", ["evening", 1])];

  it("starts with the coming moment, and moves on once it is over", () => {
    const [now, evening] = timeline(daily, noonOf26);
    expect(now.props.next).toMatchObject({ id: "evening", lines: [{ name: "A", quantity: "½" }, { name: "B", quantity: "1" }] });
    expect(now.props.day.map(({ id }) => id)).toEqual(["morning", "evening"]);
    expect(evening.date).toEqual(new Date(2026, 11, 26, 21, 0));
    expect(evening.props.next).toMatchObject({ id: "morning", title: "widgets.tomorrow_morning" });
  });

  it("keeps a moment a while after its hour", () => {
    expect(timeline(daily, new Date(2026, 11, 26, 9, 59))[0].props.next?.id).toBe("morning");
    expect(timeline(daily, new Date(2026, 11, 26, 10, 0))[0].props.next?.id).toBe("evening");
  });

  it("follows treatments that are not taken every day", () => {
    const [first] = timeline([medicine("C", ["morning", 1, "2026-12-27"])], noonOf26);
    expect(first.props).toMatchObject({ day: [], next: { id: "morning" }, empty: null });
    expect(timeline([medicine("C", ["morning", 1, "2026-12-28"])], noonOf26)[0].props).toMatchObject({ next: null, empty: "widgets.nothing" });
  });

  it("adds up the intakes of one medicine at the same moment", () => {
    expect(timeline([medicine("A", ["evening", 0.1], ["evening", 0.2])], noonOf26)[0].props.next?.lines).toEqual([{ name: "A", quantity: "0,3" }]);
  });
});

it("asks to open the application rather than show intakes that may have changed", () => {
  const entries = timeline([medicine("A", ["morning", 1])], noonOf26);
  expect(entries.at(-1)).toMatchObject({ date: new Date(2027, 0, 2), props: { next: null, day: [], empty: "widgets.outdated" } });
  expect(entries.map(({ date }) => date.getTime())).toEqual([...entries.map(({ date }) => date.getTime())].sort((a, b) => a - b));
});

it("never goes back in time when two moments are set in another order", () => {
  const entries = timeline([medicine("A", ["morning", 1], ["noon", 1], ["bedtime", 1])], new Date(2026, 11, 26, 0, 0), { ...defaultMomentTimes, morning: "13:00", noon: "12:00", bedtime: "23:30" });
  const dates = entries.map(({ date }) => date.getTime());
  expect(new Set(dates).size).toBe(dates.length);
  expect(dates).toEqual([...dates].sort((a, b) => a - b));
});
