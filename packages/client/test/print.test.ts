import { expect, it } from "vitest";
import { createFormat, type Medicine, medicinesDocument } from "../src";

const t = (key: string, values?: Record<string, unknown>) => `${key}${values ? JSON.stringify(values) : ""}`;
const format = createFormat(t, "fr");
const medicine = (name: string, schedules: Medicine["schedules"]) => ({ id: name, name, doseMg: 500, stock: 0, boxCapacity: 0, stockAlertThreshold: 0, schedules }) as unknown as Medicine;
const morning = [{ timeOfDay: "morning", tabletCount: 1, intervalDays: 1, startDate: "2026-01-01", endDate: null }] as unknown as Medicine["schedules"];
const page = (withIdle: boolean) => medicinesDocument({ name: "Papi <b>Louis</b>", day: "2026-12-25", medicines: [medicine("Taken & co", morning), medicine("Idle", [])], withIdle, language: "fr", t, format });

it("writes the medicines that are taken, and the others only when asked", () => {
  expect(page(false)).toContain("Taken &#38; co");
  expect(page(false)).not.toContain("Idle");
  expect(page(true)).toContain("Idle");
});

it("never reads a name as HTML", () => {
  expect(page(true)).not.toContain("<b>");
  expect(page(true)).toContain("Papi &#60;b&#62;Louis&#60;/b&#62;");
});

it("writes the message to send to whoever buys", () => {
  expect(format.shoppingMessage("Papi", [{ name: "A", doseMg: 500, stock: -3 }, { name: "B", doseMg: null, stock: 0 }]).split("\n")).toHaveLength(3);
});

it("says a stock is empty only when nothing is left", () => {
  const past = "2020-01-01";
  expect(format.lowStock([{ name: "A", until: past, stock: 4 }])).toContain("stock_alert_line.left");
  expect(format.lowStock([{ name: "A", until: past, stock: 0 }])).toContain("stock_alert_line.empty");
  expect(format.lowStock([{ name: "A", until: "2999-01-01", stock: 4 }])).toContain("stock_alert_line.until");
  expect(format.shortage(-2)).toBe("medicine_list.empty_stock");
});
