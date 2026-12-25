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
      { id: ids.Daily, name: "Daily", form: "tablet", inPillbox: true, stock: 30, tablets: 7.5 },
      { id: ids.Ending, name: "Ending", form: "tablet", inPillbox: true, stock: 2, tablets: 3 },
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
  // The other members are told once: the notification of the undone pillbox is gone.
  const told = (await (await call(viewer, "GET", "/api/notifications")).json()).filter((n: any) => n.type === "pillbox_filled");
  expect(told).toEqual([expect.objectContaining({ data: { calendarName: "Pillbox", actorName: "owner", fillId, weekStart: "2026-06-01" } })]);
  expect(await (await call(owner, "GET", "/api/notifications")).json()).toEqual([]);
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

test("the history lists the pillboxes in use, with who prepared them and what they took", async () => {
  await call(owner, "POST", base, { week: "2026-06-08" });
  const history = await (await call(viewer, "GET", `${base}/history`)).json();
  expect(history).toEqual([
    expect.objectContaining({ weekStart: "2026-06-08", preparedByName: "owner", tablets: 28 }),
    expect.objectContaining({ weekStart: "2026-06-01", preparedByName: "owner", tablets: 31 }),
  ]);
});

test("a missed intake goes back into the stock once, and can be undone", async () => {
  const missed = `${calendarPath}/missed-intakes`;
  // Daily now takes 4 every morning.
  const intake = { medicineId: ids.Daily, from: "2026-06-02", to: "2026-06-02", timeOfDay: "morning" };
  const before = (await stocks()).Daily;
  expect((await call(viewer, "POST", missed, intake)).status).toBe(403);
  await Promise.all([call(owner, "POST", missed, intake), call(owner, "POST", missed, intake)]);
  expect((await stocks()).Daily).toBe(before + 4);
  expect(await (await call(viewer, "GET", `${missed}?from=2026-06-01&to=2026-06-07`)).json())
    .toEqual([{ medicineId: ids.Daily, date: "2026-06-02", timeOfDay: "morning", tabletCount: 4 }]);

  // Several days: the one already reported is left out, and so is the week never prepared.
  const days = { medicineId: ids.Daily, from: "2026-05-28", to: "2026-06-03" };
  const preview = await (await call(viewer, "POST", `${missed}/preview`, days)).json();
  expect(preview).toMatchObject({ stock: before + 4, tablets: 8 });
  expect(preview.intakes.map((i: any) => i.date)).toEqual(["2026-06-01", "2026-06-03"]);
  expect((await stocks()).Daily).toBe(before + 4);

  expect((await call(viewer, "DELETE", missed, intake)).status).toBe(403);
  expect((await call(owner, "DELETE", missed, intake)).status).toBe(204);
  expect((await stocks()).Daily).toBe(before);
});

test("missed intakes: refused in the future, over too long, and from another calendar", async () => {
  const missed = `${calendarPath}/missed-intakes`;
  const post = async (from: string, to: string) => (await call(owner, "POST", missed, { medicineId: ids.Daily, from, to })).status;
  expect(await post("2999-01-01", "2999-01-01")).toBe(400);
  expect(await post("2026-06-03", "2026-06-02")).toBe(400);
  expect(await post("2026-01-01", "2026-06-02")).toBe(400);
  const other = await (await call(viewer, "POST", "/api/calendars", { name: "Not theirs" })).json();
  const intake = { medicineId: ids.Daily, from: "2026-06-02", to: "2026-06-02" };
  expect((await call(viewer, "POST", `/api/calendars/${other.id}/missed-intakes`, intake)).status).toBe(404);
  await call(owner, "POST", missed, intake);
  await call(viewer, "DELETE", `/api/calendars/${other.id}/missed-intakes`, intake);
  expect(await (await call(owner, "GET", `${missed}?from=2026-06-02&to=2026-06-02`)).json()).toHaveLength(1);
});

test("restoring a pillbox does not give missed intakes back a second time", async () => {
  // 4 tablets of Daily were reported as missed on June 2, in the test above.
  const before = (await stocks()).Daily;
  await call(owner, "POST", `${base}/${fillId}/restore`);
  // The week took 28: 4 are already back.
  expect((await stocks()).Daily).toBe(before + 24);
});

test("in daily mode, a missed intake needs no pillbox; an untracked medicine has nothing to give back", async () => {
  await call(owner, "PATCH", calendarPath, { stockDecrement: "daily" });
  const preview = async (medicineId: string) => (await call(owner, "POST", `${calendarPath}/missed-intakes/preview`, { medicineId, from: "2026-05-04", to: "2026-05-05" })).json();
  expect(await preview(ids.Daily)).toMatchObject({ tablets: 8 });
  expect(await preview(ids.Untracked)).toMatchObject({ tablets: 0, intakes: [] });
});

test("the total of a week counts tablets only: millilitres are not added to them", async () => {
  await call(owner, "PATCH", calendarPath, { stockDecrement: "pillbox" });
  await call(owner, "POST", `${calendarPath}/medicines`, { name: "Syrup", form: "syrup", boxCapacity: 150, stock: 150, schedules: [{ timeOfDay: "bedtime", tabletCount: 5 }] });
  const before = (await (await call(viewer, "GET", `${base}?week=2026-07-06`)).json()).medicines;
  const tablets = before.filter((m: { form: string }) => m.form === "tablet").reduce((sum: number, m: { tablets: number }) => sum + m.tablets, 0);
  expect(before.find((m: { name: string }) => m.name === "Syrup")).toMatchObject({ tablets: 35, inPillbox: false });
  expect((await call(owner, "POST", base, { week: "2026-07-06" })).status).toBe(201);
  const [latest] = await (await call(viewer, "GET", `${base}/history`)).json();
  expect(latest).toMatchObject({ weekStart: "2026-07-06", tablets });
});
