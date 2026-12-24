import { afterAll, beforeAll, expect, test } from "vitest";
import { pool } from "../src/db/client.js";
import { app, post, signedIn } from "./helpers.js";

type User = Awaited<ReturnType<typeof signedIn>>;
let owner: User, friend: User, helper: User, stranger: User;
let base: string, calendarId: string;

const call = (user: User, method: string, path: string, body?: unknown) =>
  app.request(path, {
    method,
    headers: { ...user.headers, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
const json = async (user: User, path: string) => (await call(user, "GET", path)).json();
const types = async (user: User) => (await json(user, "/api/notifications")).map((n: any) => n.type);

beforeAll(async () => {
  [owner, friend, helper, stranger] = await Promise.all(["owner", "friend", "helper", "stranger"].map((n) => signedIn(`${n}@sharing.test`)));
  calendarId = (await (await call(owner, "POST", "/api/calendars", { name: "Shared" })).json()).id;
  base = `/api/calendars/${calendarId}/members`;
});

afterAll(() => pool.end());

let friendMember: string, helperMember: string;

test("an invitation gives no access until the invited account accepts it", async () => {
  const res = await call(owner, "POST", base, { email: "Friend@Sharing.test", role: "editor" });
  expect(res.status).toBe(201);
  friendMember = (await res.json()).id;
  expect((await call(owner, "POST", base, { email: "friend@sharing.test", role: "viewer" })).status).toBe(409);
  expect((await call(owner, "POST", base, { email: "owner@sharing.test", role: "viewer" })).status).toBe(409);

  expect((await call(friend, "GET", `/api/calendars/${calendarId}`)).status).toBe(404);
  expect(await types(friend)).toEqual(["invitation_received"]);
  expect(await json(friend, "/api/invitations")).toEqual([
    expect.objectContaining({ id: friendMember, calendarName: "Shared", role: "editor", invitedBy: "owner" }),
  ]);

  // Nobody else can accept it, even knowing its id.
  expect((await call(stranger, "POST", `/api/invitations/${friendMember}/accept`)).status).toBe(404);
  expect((await call(friend, "POST", `/api/invitations/${friendMember}/accept`)).status).toBe(204);
  expect((await call(friend, "POST", `/api/invitations/${friendMember}/accept`)).status).toBe(404);
  expect(await json(friend, `/api/calendars/${calendarId}`)).toMatchObject({ role: "editor" });
  expect(await types(owner)).toEqual(["invitation_accepted"]);
});

test("an invitation sent to an address reaches the account created later, once its e-mail is confirmed", async () => {
  helperMember = (await (await call(owner, "POST", base, { email: "late@sharing.test", role: "viewer" })).json()).id;
  // Signed up but address not confirmed: the invitation stays out of reach.
  await post("/api/auth/sign-up/email", { name: "late", email: "late@sharing.test", password: "correct horse battery" });
  const late = await signedIn("late@sharing.test");
  expect(await json(late, "/api/invitations")).toEqual([expect.objectContaining({ id: helperMember, role: "viewer" })]);
  expect((await call(late, "POST", `/api/invitations/${helperMember}/decline`)).status).toBe(204);
  expect(await json(late, "/api/invitations")).toEqual([]);
  expect(await types(owner)).toContain("invitation_declined");
  expect((await json(owner, base)).map((m: any) => m.email)).toEqual(["owner@sharing.test", "friend@sharing.test"]);
});

test("only admins and the owner manage members; the owner cannot be changed or removed", async () => {
  expect((await call(friend, "POST", base, { email: "helper@sharing.test", role: "viewer" })).status).toBe(403);
  expect((await call(owner, "POST", base, { email: "helper@sharing.test", role: "owner" })).status).toBe(400);
  helperMember = (await (await call(owner, "POST", base, { email: "helper@sharing.test", role: "viewer" })).json()).id;
  await call(helper, "POST", `/api/invitations/${helperMember}/accept`);

  expect((await call(friend, "PATCH", `${base}/${helperMember}`, { role: "admin" })).status).toBe(403);
  expect((await call(friend, "DELETE", `${base}/${helperMember}`)).status).toBe(403);
  expect((await call(owner, "PATCH", `${base}/${friendMember}`, { role: "admin" })).status).toBe(204);
  expect((await call(friend, "PATCH", `${base}/${helperMember}`, { role: "editor" })).status).toBe(204);

  const ownerMember = (await json(owner, base)).find((m: any) => m.role === "owner").id;
  expect((await call(friend, "PATCH", `${base}/${ownerMember}`, { role: "viewer" })).status).toBe(403);
  expect((await call(friend, "DELETE", `${base}/${ownerMember}`)).status).toBe(403);
  expect((await call(owner, "DELETE", `${base}/${ownerMember}`)).status).toBe(403);
  expect((await call(stranger, "GET", base)).status).toBe(404);
});

test("a member can leave; a removed member loses access at once", async () => {
  expect((await call(helper, "DELETE", `${base}/${helperMember}`)).status).toBe(204);
  expect((await call(helper, "GET", `/api/calendars/${calendarId}`)).status).toBe(404);
  expect(await types(owner)).toContain("member_left");

  expect((await call(owner, "DELETE", `${base}/${friendMember}`)).status).toBe(204);
  expect((await call(friend, "GET", `/api/calendars/${calendarId}`)).status).toBe(404);
  expect(await types(friend)).toContain("member_removed");
});

test("notifications belong to their recipient", async () => {
  const [first] = await json(owner, "/api/notifications");
  expect(first).toMatchObject({ readAt: null, calendarName: "Shared" });
  // Another user can neither read nor delete it.
  expect((await call(friend, "POST", `/api/notifications/${first.id}/read`)).status).toBe(204);
  expect((await call(friend, "DELETE", `/api/notifications/${first.id}`)).status).toBe(204);
  expect((await json(owner, "/api/notifications"))[0]).toMatchObject({ id: first.id, readAt: null });

  await call(owner, "POST", "/api/notifications/read");
  expect((await json(owner, "/api/notifications")).every((n: any) => n.readAt)).toBe(true);
  await call(owner, "DELETE", `/api/notifications/${first.id}`);
  expect((await json(owner, "/api/notifications")).map((n: any) => n.id)).not.toContain(first.id);
});
