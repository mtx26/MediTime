import { describe, expect, it } from "vitest";
import { createFormat, defaultMomentTimes, intakesTimeline, type Medicine, pillboxTimeline, pillboxToFill, stockTimeline, type TimeOfDay, widgetContent } from "../src";

const t = (key: string) => key;
const format = createFormat(t, "fr");
const medicine = (name: string, ...intakes: [TimeOfDay, number, string?][]) => ({
  name, form: "tablet", schedules: intakes.map(([timeOfDay, tabletCount, startDate]) => ({ timeOfDay, tabletCount, intervalDays: startDate ? 2 : 1, startDate: startDate ?? null, endDate: null })),
}) as unknown as Medicine;
const timeline = (medicines: Medicine[], now: Date, times = defaultMomentTimes, hideNames = false) => intakesTimeline({ name: "Mamie" }, medicines, times, t, format, hideNames, now);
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
    expect(first.props).toMatchObject({ day: [], next: { id: "morning" }, empty: undefined });
    expect(timeline([medicine("C", ["morning", 1, "2026-12-28"])], noonOf26)[0].props).toMatchObject({ next: undefined, empty: "widgets.nothing" });
  });

  it("adds up the intakes of one medicine at the same moment", () => {
    expect(timeline([medicine("A", ["evening", 0.1], ["evening", 0.2])], noonOf26)[0].props.next?.lines).toEqual([{ name: "A", quantity: "0,3" }]);
  });
});

it("asks to open the application rather than show intakes that may have changed", () => {
  const entries = timeline([medicine("A", ["morning", 1])], noonOf26);
  expect(entries.at(-1)).toMatchObject({ date: new Date(2027, 0, 2), props: { day: [], empty: "widgets.outdated" } });
  expect(entries.map(({ date }) => date.getTime())).toEqual([...entries.map(({ date }) => date.getTime())].sort((a, b) => a - b));
});

it("never goes back in time when two moments are set in another order", () => {
  const entries = timeline([medicine("A", ["morning", 1], ["noon", 1], ["bedtime", 1])], new Date(2026, 11, 26, 0, 0), { ...defaultMomentTimes, morning: "13:00", noon: "12:00", bedtime: "23:30" });
  const dates = entries.map(({ date }) => date.getTime());
  expect(new Set(dates).size).toBe(dates.length);
  expect(dates).toEqual([...dates].sort((a, b) => a - b));
});

const day = (entries: { date: Date }[], index: number) => [entries[index].date.getDate(), entries[index].date.getHours()];

describe("medicines to buy again", () => {
  const bisoprolol = { ...medicine("Bisoprolol", ["morning", 1]), stock: 9, boxCapacity: 30, stockAlertThreshold: 7 };
  const calendar = { id: "c", name: "Mamie" };

  it("goes down each day when the stock follows the days", () => {
    const entries = stockTimeline({ ...calendar, stockDecrement: "daily" }, [bisoprolol], undefined, t, format, false, noonOf26);
    expect(entries.map(({ props }) => props.count)).toEqual([0, 0, 1, 1, 1, 1, 1, 0]);
    expect(entries[1].props.empty).toBe("widgets.enough");
    expect(day(entries, 2)).toEqual([28, 0]);
    expect(entries[2].props.first).toEqual({ name: "Bisoprolol", left: "medicine_list.left", share: 7 / 30 });
    expect(entries[7].props.empty).toBe("widgets.outdated");
  });

  it("stays the same until the pillbox is filled", () => {
    const pillbox = { weekStart: "2026-12-21", fill: {}, medicines: [] };
    const entries = stockTimeline({ ...calendar, stockDecrement: "pillbox" }, [{ ...bisoprolol, stock: 6 }], pillbox, t, format, false, noonOf26);
    expect(entries.slice(0, 7).every(({ props }) => props.first?.share === 0.2)).toBe(true);
  });

  it("never mentions a medicine whose stock is not tracked", () => {
    const entries = stockTimeline({ ...calendar, stockDecrement: "daily" }, [{ ...bisoprolol, boxCapacity: 0, stock: 0 }], undefined, t, format, false, noonOf26);
    expect(entries.every(({ props }) => props.count === 0)).toBe(true);
  });
});

describe("the pillbox to fill", () => {
  // 26 December 2026 is a Saturday.
  const week = (weekStart: string, fill: unknown, medicines = [{}]) => ({ weekStart, fill, medicines });
  const fills = (fill: unknown, next: unknown = null) => pillboxTimeline({ id: "c", name: "Mamie" }, week("2026-12-21", fill), week("2026-12-28", next), t, format, noonOf26).map(({ props }) => props.fill?.page ?? null);

  it("offers the next week from Sunday once this one is filled", () => {
    const next = "/calendar/c/pillbox?week=2026-12-28";
    expect(fills({})).toEqual([null, next, next, next, next, next, next, null]);
  });
  it("offers this week until Saturday, and the next one from Sunday even if this one was not filled", () => expect(fills(null).slice(0, 3)).toEqual(["/calendar/c/pillbox?week=2026-12-21", "/calendar/c/pillbox?week=2026-12-28", "/calendar/c/pillbox?week=2026-12-28"]));
  it("still offers this week on Sunday when the next one is filled", () => expect(fills(null, {}).slice(0, 3)).toEqual(["/calendar/c/pillbox?week=2026-12-21", "/calendar/c/pillbox?week=2026-12-21", null]));
  it("offers nothing on Sunday while the next week is not known", () => expect(pillboxToFill(week("2026-12-21", null), undefined, true)).toBeUndefined());
  it("counts the days left in the one that is filled", () => expect(pillboxTimeline({ id: "c", name: "Mamie" }, week("2026-12-21", {}), week("2026-12-28", {}), t, format, noonOf26).map(({ props }) => props.daysLeft)).toEqual([2, 1, 7, 6, 5, 4, 3, 0]));
  it("says which week is to fill, or how long the filled one lasts", () => {
    const details = (fill: unknown) => pillboxTimeline({ id: "c", name: "Mamie" }, week("2026-12-21", fill), week("2026-12-28", null), t, format, noonOf26).slice(0, 2).map(({ props }) => props.detail);
    expect(details(null)[0]).toBe("21 déc. – 27 déc.");
    expect(details({})).toEqual(["widgets.days_left", "28 déc. – 3 janv."]);
  });
  it("offers nothing when both are filled", () => expect(fills({}, {}).every((fill) => fill === null)).toBe(true));
});

describe("several calendars in one widget", () => {
  const entry = (hour: number, name: string) => ({ date: new Date(2026, 11, 26, hour), props: { name } });
  it("changes when one of them does", () => {
    const entries = widgetContent([{ id: "a", entries: [entry(0, "a0"), entry(10, "a10")] }, { id: "b", entries: [entry(8, "b8"), entry(12, "b12")] }], t, noonOf26);
    expect(entries.map(({ props }) => props.calendars.map(({ name }) => name).join())).toEqual(["a0,b8", "a0,b8", "a10,b8", "a10,b12"]);
  });
  it("asks to open the application when there is no calendar", () => expect(widgetContent([], t, noonOf26)).toEqual([{ date: noonOf26, props: { calendars: [], empty: "widgets.signed_out" } }]));
});

it("never gives a widget the names of medicines someone hides", () => {
  const taken = [medicine("Bisoprolol", ["morning", 1], ["evening", 1]), medicine("Metformine", ["evening", 1])];
  const intakes = timeline(taken, noonOf26, defaultMomentTimes, true);
  expect(intakes[0].props.next?.lines).toEqual([{ name: "widgets.hidden", quantity: "2" }]);
  const low = { name: "Bisoprolol", form: "tablet", stock: 1, boxCapacity: 30, stockAlertThreshold: 5, schedules: taken[0].schedules } as Parameters<typeof stockTimeline>[1][number];
  const stock = stockTimeline({ id: "c", name: "Mamie", stockDecrement: "daily" }, [low], undefined, t, format, true, noonOf26);
  expect(stock[0].props).toMatchObject({ count: 1, empty: "server.low_stock_several" });
  expect(JSON.stringify([intakes, stock])).not.toMatch(/Bisoprolol|Metformine/);
});
