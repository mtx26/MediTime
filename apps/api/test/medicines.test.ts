import { afterAll, beforeAll, expect, test } from "vitest";
import { db, pool } from "../src/db/client.js";
import { calendarMembers } from "../src/db/schema.js";
import { app, signedIn } from "./helpers.js";

type User = Awaited<ReturnType<typeof signedIn>>;
let owner: User, viewer: User, editor: User, stranger: User;
let base: string, otherBase: string;

const call = (user: User, method: string, path: string, body?: unknown) =>
  app.request(path, {
    method,
    headers: { ...user.headers, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });

beforeAll(async () => {
  [owner, viewer, editor, stranger] = await Promise.all(
    ["owner", "viewer", "editor", "stranger"].map((n) => signedIn(`${n}@medicines.test`)),
  );
  const calendar = await (await call(owner, "POST", "/api/calendars", { name: "Medicines" })).json();
  const other = await (await call(stranger, "POST", "/api/calendars", { name: "Other" })).json();
  base = `/api/calendars/${calendar.id}/medicines`;
  otherBase = `/api/calendars/${other.id}/medicines`;
  await db.insert(calendarMembers).values([
    { calendarId: calendar.id, userId: viewer.id, role: "viewer", acceptedAt: new Date() },
    { calendarId: calendar.id, userId: editor.id, role: "editor", acceptedAt: new Date() },
  ]);
});

afterAll(() => pool.end());

let medicineId: string;

test("an editor creates a medicine with its schedules and first stock", async () => {
  const res = await call(editor, "POST", base, {
    name: " Paracetamol ", doseMg: 2.5, boxCapacity: 30, stockAlertThreshold: 5, stock: 30,
    schedules: [{ timeOfDay: "morning", tabletCount: 0.5 }, { timeOfDay: "evening", tabletCount: 1, intervalDays: 2, startDate: "2026-06-01" }],
  });
  expect(res.status).toBe(201);
  const created = await res.json();
  expect(created).toMatchObject({
    name: "Paracetamol", doseMg: 2.5, boxCapacity: 30, stockAlertThreshold: 5, stock: 30,
    schedules: [
      { timeOfDay: "morning", intervalDays: 1, tabletCount: 0.5, startDate: null, endDate: null },
      { timeOfDay: "evening", intervalDays: 2, tabletCount: 1, startDate: "2026-06-01", endDate: null },
    ],
  });
  medicineId = created.id;
  expect(await (await call(viewer, "GET", base)).json()).toEqual([created]);
});

test("viewers read but do not write; outsiders see nothing", async () => {
  expect((await call(viewer, "POST", base, { name: "No" })).status).toBe(403);
  expect((await call(viewer, "PATCH", `${base}/${medicineId}`, { name: "No" })).status).toBe(403);
  expect((await call(viewer, "DELETE", `${base}/${medicineId}`)).status).toBe(403);
  expect((await call(viewer, "POST", `${base}/${medicineId}/stock`, { reason: "refill", delta: 1 })).status).toBe(403);
  expect((await call(stranger, "GET", base)).status).toBe(404);
  expect((await call(stranger, "PATCH", `${base}/${medicineId}`, { name: "Hacked" })).status).toBe(404);
});

test("a medicine cannot be reached through another calendar", async () => {
  // The stranger owns `otherBase` but the medicine belongs to the first calendar.
  expect((await call(stranger, "PATCH", `${otherBase}/${medicineId}`, { name: "Hacked" })).status).toBe(404);
  expect((await call(stranger, "DELETE", `${otherBase}/${medicineId}`)).status).toBe(404);
  expect((await call(stranger, "POST", `${otherBase}/${medicineId}/stock`, { reason: "refill", delta: 5 })).status).toBe(404);
  expect((await call(stranger, "GET", `${otherBase}/${medicineId}/stock`)).status).toBe(404);
  expect(await (await call(owner, "GET", base)).json()).toEqual([expect.objectContaining({ name: "Paracetamol", stock: 30 })]);
});

test("updating a medicine replaces its schedules only when a list is given", async () => {
  let res = await call(editor, "PATCH", `${base}/${medicineId}`, { stockAlertThreshold: 8 });
  expect(await res.json()).toMatchObject({ stockAlertThreshold: 8, schedules: [expect.anything(), expect.anything()] });
  res = await call(editor, "PATCH", `${base}/${medicineId}`, { schedules: [{ timeOfDay: "noon", tabletCount: 2 }] });
  expect((await res.json()).schedules).toEqual([expect.objectContaining({ timeOfDay: "noon", tabletCount: 2 })]);
});

test("invalid medicines and schedules are refused", async () => {
  const bad = [
    { name: "" }, { name: "X", boxCapacity: -1 }, { name: "X", doseMg: 0 },
    { name: "X", schedules: [{ timeOfDay: "night", tabletCount: 1 }] },
    { name: "X", schedules: [{ timeOfDay: "morning", tabletCount: 0 }] },
    { name: "X", schedules: [{ timeOfDay: "morning", tabletCount: 0.333 }] },
    { name: "X", schedules: [{ timeOfDay: "morning", tabletCount: 1, intervalDays: 0 }] },
    { name: "X", schedules: [{ timeOfDay: "morning", tabletCount: 1, startDate: "2026-02-30" }] },
    { name: "X", schedules: [{ timeOfDay: "morning", tabletCount: 1, startDate: "2026-06-02", endDate: "2026-06-01" }] },
  ];
  for (const body of bad) expect((await call(editor, "POST", base, body)).status, JSON.stringify(body)).toBe(400);
  expect((await call(editor, "PATCH", `${base}/${medicineId}`, {})).status).toBe(400);
  expect((await call(editor, "PATCH", `${base}/not-a-uuid`, { name: "X" })).status).toBe(400);
});

test("every stock change is recorded and the stock is their sum", async () => {
  const stock = (body: unknown) => call(editor, "POST", `${base}/${medicineId}/stock`, body);
  expect(await (await stock({ reason: "refill", delta: 30 })).json()).toMatchObject({ stock: 60 });
  expect(await (await stock({ reason: "correction", delta: -0.5 })).json()).toMatchObject({ stock: 59.5 });
  for (const body of [{ reason: "refill", delta: -5 }, { reason: "correction", delta: 0 }, { reason: "daily_intake", delta: -1 }, { reason: "refill", delta: 1.005 }]) {
    expect((await stock(body)).status, JSON.stringify(body)).toBe(400);
  }
  const history = await (await call(viewer, "GET", `${base}/${medicineId}/stock`)).json();
  expect(history.map((m: any) => [m.reason, m.delta, m.createdBy])).toEqual([
    ["correction", -0.5, editor.id], ["refill", 30, editor.id], ["initial", 30, editor.id],
  ]);
});

test("a deleted medicine goes to the trash with its history and can be restored", async () => {
  expect((await call(editor, "DELETE", `${base}/${medicineId}`)).status).toBe(204);
  expect(await (await call(owner, "GET", base)).json()).toEqual([]);
  expect((await call(editor, "PATCH", `${base}/${medicineId}`, { name: "Ghost" })).status).toBe(404);
  expect((await call(editor, "POST", `${base}/${medicineId}/stock`, { reason: "refill", delta: 1 })).status).toBe(404);
  expect(await (await call(owner, "GET", `${base}?trash=true`)).json()).toEqual([expect.objectContaining({ id: medicineId, stock: 59.5 })]);

  expect((await call(editor, "POST", `${base}/${medicineId}/restore`)).status).toBe(204);
  expect(await (await call(owner, "GET", base)).json()).toEqual([expect.objectContaining({ id: medicineId, stock: 59.5 })]);
  expect((await call(editor, "POST", `${base}/${medicineId}/restore`)).status).toBe(404);
});

test("grouped changes are saved together, or not at all", async () => {
  const list = async () => (await (await call(owner, "GET", base)).json()).map((m: any) => m.name);
  const make = async (name: string) => (await (await call(editor, "POST", base, { name, schedules: [{ timeOfDay: "noon", tabletCount: 1 }] })).json()).id as string;
  const [kept, dropped] = [await make("Grouped kept"), await make("Grouped dropped")];
  const before = await list();
  const changes = { create: [{ name: "Grouped new", doseMg: 5 }], update: [{ id: kept, doseMg: 10, schedules: [] }], remove: [dropped] };
  expect((await call(viewer, "POST", `${base}/changes`, changes)).status).toBe(403);
  // A medicine of another calendar: nothing of the rest is kept.
  const foreign = (await (await call(stranger, "POST", otherBase, { name: "Foreign" })).json()).id;
  expect((await call(editor, "POST", `${base}/changes`, { ...changes, remove: [dropped, foreign] })).status).toBe(404);
  expect((await call(editor, "POST", `${base}/changes`, { ...changes, update: [{ id: foreign, name: "Taken" }] })).status).toBe(404);
  expect(await list()).toEqual(before);

  expect((await call(editor, "POST", `${base}/changes`, changes)).status).toBe(204);
  expect(await list()).toContain("Grouped new");
  expect(await list()).not.toContain("Grouped dropped");
  const all = await (await call(owner, "GET", base)).json();
  expect(all.find((m: any) => m.id === kept)).toMatchObject({ name: "Grouped kept", doseMg: 10, schedules: [] });
});

test("the form decides whether a medicine goes in the pillbox, until someone says otherwise", async () => {
  const create = async (body: object) => (await call(editor, "POST", base, { name: "Form", ...body })).json();
  expect(await create({})).toMatchObject({ form: "tablet", inPillbox: true });
  expect(await create({ form: "sachet" })).toMatchObject({ form: "sachet", inPillbox: true });
  const syrup = await create({ form: "syrup", schedules: [{ timeOfDay: "afternoon", tabletCount: 5 }, { timeOfDay: "bedtime", tabletCount: 2.5 }] });
  expect(syrup).toMatchObject({ form: "syrup", inPillbox: false });
  expect(syrup.schedules.map((s: { timeOfDay: string }) => s.timeOfDay)).toEqual(["afternoon", "bedtime"]);
  expect(await create({ form: "inhaler", inPillbox: true })).toMatchObject({ inPillbox: true });
  // Changing the form afterwards leaves the answer as it is: the client decides what to propose.
  const changed = await (await call(editor, "PATCH", `${base}/${syrup.id}`, { form: "capsule" })).json();
  expect(changed).toMatchObject({ form: "capsule", inPillbox: false });
  expect((await call(editor, "POST", base, { name: "Bad", form: "powder" })).status).toBe(400);
});
