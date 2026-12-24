import { afterAll, beforeAll, expect, test } from "vitest";
import { db, pool } from "../src/db/client.js";
import { calendarMembers } from "../src/db/schema.js";
import { app, signedIn } from "./helpers.js";

type User = Awaited<ReturnType<typeof signedIn>>;
let owner: User, viewer: User;
let base: string, calendarPath: string;
const ids: Record<string, string> = {};

const call = (user: User, method: string, path: string, body?: unknown) =>
  app.request(path, {
    method,
    headers: { ...user.headers, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
const stocks = async () =>
  Object.fromEntries((await (await call(owner, "GET", `${calendarPath}/medicines`)).json()).map((m: any) => [m.name, m.stock]));

beforeAll(async () => {
  [owner, viewer] = await Promise.all(["owner", "viewer"].map((n) => signedIn(`${n}@pillbox.test`)));
  const calendar = await (await call(owner, "POST", "/api/calendars", { name: "Pillbox" })).json();
  calendarPath = `/api/calendars/${calendar.id}`;
  base = `${calendarPath}/pillbox`;
  await db.insert(calendarMembers).values({ calendarId: calendar.id, userId: viewer.id, role: "viewer", acceptedAt: new Date() });
  const medicines = [
    // 0.5 every morning + 1 every second evening from Monday: 3.5 + 4 = 7.5 a week.
    { name: "Daily", boxCapacity: 30, stock: 30, schedules: [{ timeOfDay: "morning", tabletCount: 0.5 }, { timeOfDay: "evening", tabletCount: 1, intervalDays: 2, startDate: "2026-06-01" }] },
    // Ends on Wednesday: 3 tablets that week.
    { name: "Ending", boxCapacity: 20, stock: 2, schedules: [{ timeOfDay: "noon", tabletCount: 1, endDate: "2026-06-03" }] },
    // Stock not tracked (no box capacity) and nothing scheduled: both left alone.
    { name: "Untracked", boxCapacity: 0, schedules: [{ timeOfDay: "morning", tabletCount: 1 }] },
    { name: "Unscheduled", boxCapacity: 10, stock: 10 },
  ];
  for (const m of medicines) ids[m.name] = (await (await call(owner, "POST", `${calendarPath}/medicines`, m)).json()).id;
});

afterAll(() => pool.end());

let fillId: string;

test("the preview lists what the week takes, from any day of that week", async () => {
  const preview = await (await call(viewer, "GET", `${base}?week=2026-06-04`)).json();
  expect(preview).toEqual({
    weekStart: "2026-06-01",
    fill: null,
    medicines: [
      { id: ids.Daily, name: "Daily", stock: 30, tablets: 7.5 },
      { id: ids.Ending, name: "Ending", stock: 2, tablets: 3 },
    ],
  });
});

test("preparing the pillbox takes the tablets once, even if asked twice", async () => {
  expect((await call(viewer, "POST", base, { week: "2026-06-01" })).status).toBe(403);
  const [first, second] = await Promise.all([
    call(owner, "POST", base, { week: "2026-06-03" }),
    call(owner, "POST", base, { week: "2026-06-07" }),
  ]);
  expect([first.status, second.status].sort()).toEqual([201, 409]);
  fillId = (await (first.status === 201 ? first : second).json()).fill.id;

  // Stock may go below zero: the tablets were really taken, the record must say so.
  expect(await stocks()).toEqual({ Daily: 22.5, Ending: -1, Untracked: 0, Unscheduled: 10 });
  expect((await (await call(viewer, "GET", `${base}?week=2026-06-01`)).json()).fill).toMatchObject({ id: fillId, preparedBy: owner.id });
  // Another week is independent.
  expect((await (await call(viewer, "GET", `${base}?week=2026-06-08`)).json()).fill).toBeNull();
});

test("restoring gives back exactly what was taken, even after the schedules changed", async () => {
  await call(owner, "PATCH", `${calendarPath}/medicines/${ids.Daily}`, { schedules: [{ timeOfDay: "morning", tabletCount: 4 }] });
  expect((await call(viewer, "POST", `${base}/${fillId}/restore`)).status).toBe(403);
  expect((await call(owner, "POST", `${base}/${fillId}/restore`)).status).toBe(204);
  expect(await stocks()).toEqual({ Daily: 30, Ending: 2, Untracked: 0, Unscheduled: 10 });
  // Already restored: nothing left to give back.
  expect((await call(owner, "POST", `${base}/${fillId}/restore`)).status).toBe(404);
  expect(await stocks()).toEqual({ Daily: 30, Ending: 2, Untracked: 0, Unscheduled: 10 });
  // The week is free again.
  const again = await call(owner, "POST", base, { week: "2026-06-01" });
  expect(again.status).toBe(201);
  fillId = (await again.json()).fill.id;
});

test("a pillbox of another calendar cannot be restored, and daily mode has no pillbox", async () => {
  const other = await (await call(viewer, "POST", "/api/calendars", { name: "Viewer's own" })).json();
  // `fillId` is an active pillbox of the first calendar.
  expect((await call(viewer, "POST", `/api/calendars/${other.id}/pillbox/${fillId}/restore`)).status).toBe(404);
  expect((await (await call(owner, "GET", `${base}?week=2026-06-01`)).json()).fill).toMatchObject({ id: fillId });
  await call(viewer, "PATCH", `/api/calendars/${other.id}`, { stockDecrement: "daily" });
  expect((await call(viewer, "POST", `/api/calendars/${other.id}/pillbox`, { week: "2026-06-01" })).status).toBe(409);
  expect((await call(owner, "POST", base, { week: "June" })).status).toBe(400);
});
