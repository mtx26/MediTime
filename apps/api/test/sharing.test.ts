import { afterAll, beforeAll, expect, test } from "vitest";
import { pool } from "../src/db/client.js";
import { app, post, provider, sentEmails, signedIn } from "./helpers.js";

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
  // Until it is accepted, the calendar only sees the address it invited.
  expect((await json(owner, base)).at(-1)).toEqual({ id: friendMember, role: "editor", acceptedAt: null, userId: null, name: null, image: null, email: "friend@sharing.test" });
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

test("invitations sent by someone who loses the right to invite are cancelled", async () => {
  // `friend` is admin here: one invitation dies with a demotion, the other with a removal.
  const invite = async (email: string) => (await (await call(friend, "POST", base, { email, role: "viewer" })).json()).id;
  const pendingIds = async () => (await json(owner, base)).filter((m: any) => !m.acceptedAt).map((m: any) => m.id);

  const first = await invite("stranger@sharing.test");
  expect(await pendingIds()).toEqual([first]);
  const links = `/api/calendars/${calendarId}/links`;
  const share = (await (await call(friend, "POST", links, { kind: "share" })).json()).token;
  const ics = (await (await call(friend, "POST", links, { kind: "ics" })).json()).token;
  await call(owner, "PATCH", `${base}/${friendMember}`, { role: "editor" });
  expect(await pendingIds()).toEqual([]);
  // The share link was an admin's power; the personal ICS feed stays.
  expect((await app.request(`/api/public/share/${share}`)).status).toBe(404);
  expect((await app.request(`/api/public/ics/${ics}.ics`)).status).toBe(200);
  expect((await call(stranger, "POST", `/api/invitations/${first}/accept`)).status).toBe(404);
  await call(owner, "PATCH", `${base}/${friendMember}`, { role: "admin" });
});

test("a member can leave; a removed member loses access at once", async () => {
  const pendingByFriend = (await (await call(friend, "POST", base, { email: "stranger@sharing.test", role: "viewer" })).json()).id;
  expect((await call(helper, "DELETE", `${base}/${helperMember}`)).status).toBe(204);
  expect((await call(helper, "GET", `/api/calendars/${calendarId}`)).status).toBe(404);
  expect(await types(owner)).toContain("member_left");

  expect((await call(owner, "DELETE", `${base}/${friendMember}`)).status).toBe(204);
  expect((await call(friend, "GET", `/api/calendars/${calendarId}`)).status).toBe(404);
  expect(await types(friend)).toContain("member_removed");
  expect((await call(stranger, "POST", `/api/invitations/${pendingByFriend}/accept`)).status).toBe(404);

  // What the removed member still reads is what was true then, not the calendar's new name.
  await call(owner, "PATCH", `/api/calendars/${calendarId}`, { name: "Renamed after removal" });
  expect((await json(friend, "/api/notifications")).map((n: any) => n.data.calendarName)).toEqual(["Shared", "Shared"]);
});

test("notifications belong to their recipient", async () => {
  const [first] = await json(owner, "/api/notifications");
  expect(first).toMatchObject({ readAt: null, data: { calendarName: "Shared" } });
  // Another user can neither read nor delete it.
  expect((await call(friend, "POST", `/api/notifications/${first.id}/read`)).status).toBe(204);
  expect((await call(friend, "DELETE", `/api/notifications/${first.id}`)).status).toBe(204);
  expect((await json(owner, "/api/notifications"))[0]).toMatchObject({ id: first.id, readAt: null });

  await call(owner, "POST", "/api/notifications/read");
  expect((await json(owner, "/api/notifications")).every((n: any) => n.readAt)).toBe(true);
  await call(owner, "DELETE", `/api/notifications/${first.id}`);
  expect((await json(owner, "/api/notifications")).map((n: any) => n.id)).not.toContain(first.id);
});

test("an invitation is e-mailed in the chosen language, without any text its author wrote", async () => {
  const calendar = await (await call(owner, "POST", "/api/calendars", { name: "Urgent: https://evil.example" })).json();
  const invite = async (email: string) => (await call(owner, "POST", `/api/calendars/${calendar.id}/members`, { email, role: "viewer", language: "fr" })).json();
  const sent = await invite("new@sharing.test");
  expect(sent.emailed).toBe(true);
  const email = sentEmails.findLast((e) => e.to === "new@sharing.test")!;
  expect(email.subject).toBe("Une invitation sur MediTime");
  expect(email.html).toContain(`/fr/accept-invite?invitation=${sent.id}`);
  expect(email.html).toContain("owner@sharing.test");
  expect(email.html).not.toContain("evil.example");
  // The same message without HTML, for mail clients that show text only.
  expect(email.text).toContain(`/fr/accept-invite?invitation=${sent.id}`);
  expect(email.text).toContain("owner@sharing.test");
  expect(email.text).not.toContain("<");
  // Cancelling and inviting again does not flood the address.
  const emails = [];
  for (let id = sent.id, i = 0; i < 3; i++) {
    await call(owner, "DELETE", `/api/calendars/${calendar.id}/members/${id}`);
    const again = await invite("new@sharing.test");
    emails.push(again.emailed);
    id = again.id;
  }
  expect(emails).toEqual([true, true, false]);
  // The invitation stands when the e-mail provider is down.
  provider.down = true;
  try {
    expect(await invite("later@sharing.test")).toMatchObject({ email: "later@sharing.test", emailed: false });
  } finally { provider.down = false; }
});
