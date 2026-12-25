import { eq } from "drizzle-orm";
import { beforeAll, expect, test } from "vitest";
import { db, pool } from "../src/db/client.js";
import { calendars, medicines } from "../src/db/schema.js";
import { dayIn, decreaseDailyStock } from "../src/jobs/stock.js";
import { purgeTrash } from "../src/jobs/trash.js";
import { app, signedIn } from "./helpers.js";

type User = Awaited<ReturnType<typeof signedIn>>;
let owner: User;
const call = (method: string, path: string, body?: unknown) =>
  app.request(path, { method, headers: { ...owner.headers, "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
const json = async (method: string, path: string, body?: unknown) => (await call(method, path, body)).json();
const stockOf = async (calendarId: string, name: string) => (await json("GET", `/api/calendars/${calendarId}/medicines`)).find((m: { name: string }) => m.name === name).stock as number;
const at = (day: string, hour = 12) => new Date(`${day}T${String(hour).padStart(2, "0")}:00:00Z`);

beforeAll(async () => { owner = await signedIn("owner@jobs.test"); });

async function dailyCalendar(name: string) {
  const { id } = await json("POST", "/api/calendars", { name });
  await call("PATCH", `/api/calendars/${id}`, { stockDecrement: "daily" });
  return id as string;
}
const medicine = (calendarId: string, name: string, extra: object) =>
  call("POST", `/api/calendars/${calendarId}/medicines`, { name, stock: 20, boxCapacity: 30, stockAlertThreshold: 5, schedules: [{ timeOfDay: "morning", tabletCount: 1.5 }], ...extra });

test("the tablets of each finished day leave the stock once, late runs catch up", async () => {
  const id = await dailyCalendar("Daily");
  await medicine(id, "Every day", {});
  await medicine(id, "Not tracked", { boxCapacity: 0 });
  await medicine(id, "Every other day", { schedules: [{ timeOfDay: "evening", tabletCount: 1, intervalDays: 2, startDate: "2030-01-02" }] });
  // Medicines are dated from now: the days below come after it.
  // The first pass only starts the count: nothing is known of the days before it.
  await decreaseDailyStock(db, at("2030-01-01"), "UTC");
  // The same day again: still nothing.
  await decreaseDailyStock(db, at("2030-01-01", 23), "UTC");
  expect(await stockOf(id, "Every day")).toBe(20);
  // The next day, the first one is over. A second pass that day changes nothing.
  await decreaseDailyStock(db, at("2030-01-02"), "UTC");
  await decreaseDailyStock(db, at("2030-01-02", 18), "UTC");
  expect(await stockOf(id, "Every day")).toBe(18.5);
  // Three days without a pass: the 2nd, 3rd and 4th are caught up, each schedule on its own days.
  await decreaseDailyStock(db, at("2030-01-05"), "UTC");
  expect(await stockOf(id, "Every day")).toBe(14);
  expect(await stockOf(id, "Every other day")).toBe(18);
  expect(await stockOf(id, "Not tracked")).toBe(20);
});

test("a day ends where the owner lives, and a calendar that leaves the daily mode starts anew", async () => {
  const id = await dailyCalendar("Far away");
  await medicine(id, "Pill", {});
  await call("PATCH", "/api/me/settings", { timeZone: "Pacific/Auckland" });
  expect(dayIn("Pacific/Auckland", at("2031-03-01", 13))).toBe("2031-03-02");
  await decreaseDailyStock(db, at("2031-03-01", 10), "UTC");
  expect(await stockOf(id, "Pill")).toBe(20);
  // 13:00 UTC is already the next day in Auckland: the 1st is over there, not yet in UTC.
  await decreaseDailyStock(db, at("2031-03-01", 13), "UTC");
  expect(await stockOf(id, "Pill")).toBe(18.5);

  await call("PATCH", `/api/calendars/${id}`, { stockDecrement: "pillbox" });
  await decreaseDailyStock(db, at("2031-03-10"), "UTC");
  await call("PATCH", `/api/calendars/${id}`, { stockDecrement: "daily" });
  // The days spent in the other mode are not taken out afterwards.
  await decreaseDailyStock(db, at("2031-03-20"), "UTC");
  expect(await stockOf(id, "Pill")).toBe(18.5);
  // Renaming does not restart the count.
  await call("PATCH", `/api/calendars/${id}`, { name: "Renamed", stockDecrement: "daily" });
  await decreaseDailyStock(db, at("2031-03-21"), "UTC");
  expect(await stockOf(id, "Pill")).toBe(17);
  // The owner travels west, where it is still the 20th: that day is not taken out again.
  await call("PATCH", "/api/me/settings", { timeZone: "Pacific/Honolulu" });
  await decreaseDailyStock(db, at("2031-03-21", 6), "UTC");
  await decreaseDailyStock(db, at("2031-03-21", 12), "UTC");
  expect(await stockOf(id, "Pill")).toBe(17);
  await call("PATCH", "/api/me/settings", { timeZone: "UTC" });
});

test("the trash is emptied after the delay people are told, not before", async () => {
  const id = await dailyCalendar("Kept");
  const gone = await dailyCalendar("Gone");
  await medicine(id, "Old box", {});
  await medicine(id, "Recent box", {});
  const boxes = await json("GET", `/api/calendars/${id}/medicines`);
  const box = (name: string) => boxes.find((m: { name: string }) => m.name === name).id as string;
  for (const name of ["Old box", "Recent box"]) await call("DELETE", `/api/calendars/${id}/medicines/${box(name)}`);
  await call("DELETE", `/api/calendars/${gone}`);
  const now = new Date();
  const days = (n: number) => new Date(now.getTime() - n * 86_400_000);
  await db.update(medicines).set({ deletedAt: days(31) }).where(eq(medicines.id, box("Old box")));
  await db.update(calendars).set({ deletedAt: days(31) }).where(eq(calendars.id, gone));

  await purgeTrash(db, now, 30);
  expect((await pool.query("select name from medicines where calendar_id = $1 order by name", [id])).rows).toEqual([{ name: "Recent box" }]);
  expect((await pool.query("select count(*)::int as n from calendars where id = $1", [gone])).rows[0].n).toBe(0);
  // What was deleted less than the delay ago is still in the trash.
  expect((await pool.query("select count(*)::int as n from medicines where id = $1 and deleted_at is not null", [box("Recent box")])).rows[0].n).toBe(1);
});

test("an account says how often to be reminded, which day the pillbox is done, and in which language", async () => {
  const settings = (body?: object) => call(body ? "PATCH" : "GET", "/api/me/settings", body);
  expect(await (await settings()).json()).toMatchObject({ lowStockRepeat: "daily", pillboxDay: 7 });
  expect(await (await settings({ lowStockRepeat: "weekly", pillboxDay: null, language: "de" })).json()).toMatchObject({ lowStockRepeat: "weekly", pillboxDay: null, language: "de" });
  for (const refused of [{ pillboxDay: 0 }, { pillboxDay: 8 }, { lowStockRepeat: "hourly" }, { language: "xx" }]) expect((await settings(refused)).status).toBe(400);
  await settings({ lowStockRepeat: "daily", pillboxDay: 7 });
});
