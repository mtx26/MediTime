import { describe, expect, it } from "vitest";
import { changesToSave, comparePrescription, type Medicine, momentChanges, type PrescriptionLine, productCode, reviewLines, scheduleChanges, unchangedLine } from "../src";

const today = "2026-12-24";
const at = (timeOfDay: "morning" | "noon" | "evening", tabletCount = 1, x = {}) => ({ timeOfDay, tabletCount, intervalDays: 1, startDate: null, endDate: null, ...x });
const known = (id: string, name: string, doseMg: number | null, schedules = [at("morning")]) => ({ id, name, doseMg, schedules });

describe("product code of a box", () => {
  const code = "05400000000001";
  it.each([
    ["written identifiers", `(01)${code}(17)271231(10)AB12`],
    ["raw, followed by a date", `01${code}1727123110AB12`],
    ["raw, with its symbology and a leading separator", `]d2\x1d01${code}21XYZ`],
    ["after a serial number that looks like a code", `210199999999999999\x1d01${code}`],
    ["after a date", `17271231\x1d01${code}`],
  ])("is read %s", (_, text) => expect(productCode(text)).toBe(code));
  it.each(["", "https://example.org", "10LOT01054", "0154000", "17"])("is not invented from %j", (text) => expect(productCode(text)).toBeNull());
});

describe("prescription against the calendar", () => {
  it("pairs by name whatever its accents and case, and lists what is not on it", () => {
    const { lines, absent } = comparePrescription([{ name: "PARACETAMOL", doseMg: 500, schedules: [at("morning")] }], [known("p", "Paracétamol", 500), known("v", "Vitamine D", null)], today);
    expect(lines.map((l) => [l.name, l.current?.id])).toEqual([["Paracétamol", "p"]]);
    expect(absent.map((m) => m.id)).toEqual(["v"]);
  });
  it("tells two strengths apart, and does not choose when it cannot", () => {
    const both = [known("a", "Lévothyrox", 0.05), known("b", "Lévothyrox", 0.1)];
    expect(comparePrescription([{ name: "Levothyrox", doseMg: 0.1, schedules: [] }], both, today).lines[0].current?.id).toBe("b");
    expect(comparePrescription([{ name: "Levothyrox", doseMg: 0.2, schedules: [] }], both, today).lines[0].current).toBeNull();
    expect(comparePrescription([{ name: "Levothyrox", doseMg: 0.2, schedules: [] }, { name: "Levothyrox", doseMg: 0.3, schedules: [] }], both.slice(1), today).lines.map((l) => l.current)).toEqual([null, null]);
  });
  it("does not take one name for another that starts the same", () => {
    expect(comparePrescription([{ name: "Paracetamol codeine", doseMg: 500, schedules: [] }], [known("p", "Paracétamol", 500)], today).lines[0].current).toBeNull();
  });
  it("keeps what could not be read, and says so", () => {
    const [line] = comparePrescription([{ name: "Bisoprolol", doseMg: null, schedules: [] }], [known("b", "Bisoprolol", 2.5, [at("evening", 2)])], today).lines;
    expect(line).toMatchObject({ doseMg: 2.5, schedules: [at("evening", 2)], unread: { dose: false, schedules: false } });
    expect(comparePrescription([{ name: "New", doseMg: null, schedules: [] }], [], today).lines[0].unread).toEqual({ dose: true, schedules: true });
  });
  it("gives a first day to a new intake that skips days, and joins two lines of one medicine", () => {
    const { lines } = comparePrescription([
      { name: "Vitamine D", doseMg: 1, schedules: [at("noon", 1, { intervalDays: 7 })] }, { name: "vitamine d", doseMg: 1, schedules: [at("morning")] },
    ], [], today);
    expect(lines).toHaveLength(1);
    expect(lines[0].schedules).toEqual([at("noon", 1, { intervalDays: 7, startDate: today }), at("morning")]);
  });
  it("leaves an unchanged intake as it is stored, with the day it started", () => {
    const every2 = at("morning", 0.5, { intervalDays: 2, startDate: "2026-12-23" });
    const [line] = comparePrescription([{ name: "B", doseMg: 1, schedules: [at("morning", 0.5, { intervalDays: 2 }), at("evening")] }], [known("b", "B", 1, [every2, at("evening", 1, { startDate: "2026-01-01" })])], today).lines;
    expect(line.schedules).toEqual([every2, at("evening", 1, { startDate: "2026-01-01" })]);
  });
  it("never starts an intake after its end, nor brings a finished one back", () => {
    const past = at("morning", 1, { intervalDays: 2, endDate: "2026-12-01" });
    expect(comparePrescription([{ name: "A", doseMg: 1, schedules: [past] }], [], today).lines[0].schedules).toEqual([{ ...past, startDate: "2026-12-01" }]);
    expect(comparePrescription([{ name: "A", doseMg: 1, schedules: [] }], [known("a", "A", 1, [past, at("noon")])], today).lines[0].schedules).toEqual([at("noon")]);
  });
  it("sorts what stays, comes and goes; a finished intake is neither", () => {
    const over = at("noon", 1, { endDate: "2026-12-01" });
    const changes = scheduleChanges([at("morning"), at("evening"), over], [at("morning"), at("evening", 2)], today);
    expect(changes).toEqual({ kept: [at("morning")], added: [at("evening", 2)], removed: [at("evening")], over: [over] });
  });
});

describe("reviewing the lines", () => {
  const now = "2026-12-24";
  const intake = (timeOfDay: "morning" | "noon" | "evening", rest = {}) => ({ timeOfDay, tabletCount: 1, intervalDays: 1, startDate: null, endDate: null, ...rest });
  const known = { id: "p", name: "Paracétamol", doseMg: 500, stock: 0, boxCapacity: 0, stockAlertThreshold: 0, fmdCode: null, schedules: [intake("morning"), intake("evening"), intake("noon", { endDate: "2026-12-01" })] } as unknown as Medicine;
  const line = (rest: Partial<PrescriptionLine>): PrescriptionLine => ({ key: 0, current: known, name: known.name, doseMg: 500, schedules: [intake("morning"), intake("evening")], unread: { dose: false, schedules: false }, ...rest });

  it("sorts them by what they change", () => {
    const { added, changed, same } = reviewLines([line({}), line({ key: 1, current: null }), line({ key: 2, doseMg: 1000 })], now);
    expect([added, changed, same].map((items) => items.map((item) => item.line.key))).toEqual([[1], [2], [0]]);
  });

  it("shows the moments that change, saves the finished intakes too, and can go back", () => {
    const review = reviewLines([line({ schedules: [intake("morning"), intake("evening", { tabletCount: 2 })] })], now);
    const { touched, still } = momentChanges(review.changed[0]);
    expect(touched.map(({ moment, before, after }) => [moment, before[0].tabletCount, after[0].tabletCount])).toEqual([["evening", 1, 2]]);
    expect(still).toEqual(["morning"]);
    const { create, update, remove } = changesToSave(review, ["x"]);
    expect([create, update[0].schedules.map((s) => s.timeOfDay), remove]).toEqual([[], ["noon", "morning", "evening"], ["x"]]);
    expect(reviewLines([unchangedLine(review.changed[0].line, now)!], now).same).toHaveLength(1);
    expect(unchangedLine(line({ current: null }), now)).toBeNull();
  });
});
