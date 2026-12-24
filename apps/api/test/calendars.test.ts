import { afterAll, beforeAll, expect, test } from "vitest";
import { db, pool } from "../src/db/client.js";
import { calendarMembers } from "../src/db/schema.js";
import { app, post, signedIn } from "./helpers.js";

type User = Awaited<ReturnType<typeof signedIn>>;
let owner: User, viewer: User, editor: User, admin: User, invited: User, stranger: User;
let calendarId: string;

const call = (user: User, method: string, path: string, body?: unknown) =>
  app.request(`/api/calendars${path}`, {
    method,
    headers: { ...user.headers, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });

beforeAll(async () => {
  [owner, viewer, editor, admin, invited, stranger] = await Promise.all(
    ["owner", "viewer", "editor", "admin", "invited", "stranger"].map((n) => signedIn(`${n}@calendars.test`)),
  );
  const res = await call(owner, "POST", "", { name: "  Family  " });
  expect(res.status).toBe(201);
  const created = await res.json();
  expect(created).toMatchObject({ name: "Family", role: "owner", stockDecrement: "pillbox" });
  calendarId = created.id;
  await db.insert(calendarMembers).values([
    { calendarId, userId: viewer.id, role: "viewer", acceptedAt: new Date() },
    { calendarId, userId: editor.id, role: "editor", acceptedAt: new Date() },
    { calendarId, userId: admin.id, role: "admin", acceptedAt: new Date() },
    // Invited as admin but has not accepted yet.
    { calendarId, userId: invited.id, role: "admin" },
  ]);
});

afterAll(() => pool.end());

test("requests without a session are refused", async () => {
  expect((await app.request("/api/calendars")).status).toBe(401);
  expect((await post("/api/calendars", { name: "X" })).status).toBe(401);
});

test("each member sees the calendar with its own role; others see nothing", async () => {
  for (const [user, role] of [[owner, "owner"], [viewer, "viewer"], [editor, "editor"], [admin, "admin"]] as const) {
    expect(await (await call(user, "GET", "")).json()).toEqual([expect.objectContaining({ id: calendarId, role })]);
    expect((await call(user, "GET", `/${calendarId}`)).status).toBe(200);
  }
  for (const user of [stranger, invited]) {
    expect(await (await call(user, "GET", "")).json()).toEqual([]);
    // Same answer as for a calendar that does not exist.
    expect((await call(user, "GET", `/${calendarId}`)).status).toBe(404);
    expect((await call(user, "PATCH", `/${calendarId}`, { name: "Hacked" })).status).toBe(404);
    expect((await call(user, "DELETE", `/${calendarId}`)).status).toBe(404);
  }
  expect((await call(owner, "GET", "/00000000-0000-4000-8000-000000000000")).status).toBe(404);
  expect((await call(owner, "GET", "/not-a-uuid")).status).toBe(404);
});

test("only admins and the owner change the calendar; only the owner deletes it", async () => {
  expect((await call(viewer, "PATCH", `/${calendarId}`, { name: "No" })).status).toBe(403);
  expect((await call(editor, "PATCH", `/${calendarId}`, { name: "No" })).status).toBe(403);
  expect((await call(admin, "DELETE", `/${calendarId}`)).status).toBe(403);

  const res = await call(admin, "PATCH", `/${calendarId}`, { stockDecrement: "daily" });
  expect(await res.json()).toMatchObject({ name: "Family", stockDecrement: "daily", role: "admin" });
});

test("invalid input is refused", async () => {
  expect((await call(owner, "POST", "", { name: "   " })).status).toBe(400);
  expect((await call(owner, "POST", "", {})).status).toBe(400);
  expect((await call(owner, "POST", "", { name: "Line\nbreak" })).status).toBe(400);
  expect((await call(owner, "PATCH", `/${calendarId}`, {})).status).toBe(400);
  expect((await call(owner, "PATCH", `/${calendarId}`, { stockDecrement: "weekly" })).status).toBe(400);
});

test("a deleted calendar goes to the owner's trash and can be restored", async () => {
  expect((await call(owner, "DELETE", `/${calendarId}`)).status).toBe(204);
  expect(await (await call(owner, "GET", "")).json()).toEqual([]);
  expect((await call(editor, "GET", `/${calendarId}`)).status).toBe(404);
  expect((await call(owner, "PATCH", `/${calendarId}`, { name: "Ghost" })).status).toBe(404);

  expect(await (await call(owner, "GET", "?trash=true")).json()).toEqual([expect.objectContaining({ id: calendarId })]);
  expect(await (await call(admin, "GET", "?trash=true")).json()).toEqual([]);
  expect((await call(admin, "POST", `/${calendarId}/restore`)).status).toBe(403);

  expect((await call(owner, "POST", `/${calendarId}/restore`)).status).toBe(204);
  expect((await call(editor, "GET", `/${calendarId}`)).status).toBe(200);
  // Restoring a calendar that is not in the trash finds nothing.
  expect((await call(owner, "POST", `/${calendarId}/restore`)).status).toBe(404);
});
