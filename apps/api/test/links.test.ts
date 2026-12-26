import { afterAll, beforeAll, expect, test } from "vitest";
import { db, pool } from "../src/db/client.js";
import { calendarMembers, medicineCatalog } from "../src/db/schema.js";
import { app, post, signedIn } from "./helpers.js";

type User = Awaited<ReturnType<typeof signedIn>>;
let owner: User, viewer: User, stranger: User;
let calendarPath: string, base: string, viewerMember: string;

const call = (user: User, method: string, path: string, body?: unknown) =>
  app.request(path, {
    method,
    headers: { ...user.headers, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
const json = async (user: User, path: string) => (await call(user, "GET", path)).json();

beforeAll(async () => {
  [owner, viewer, stranger] = await Promise.all(["owner", "viewer", "stranger"].map((n) => signedIn(`${n}@links.test`)));
  const calendar = await (await call(owner, "POST", "/api/calendars", { name: "Linked" })).json();
  calendarPath = `/api/calendars/${calendar.id}`;
  base = `${calendarPath}/links`;
  [{ id: viewerMember }] = await db.insert(calendarMembers)
    .values({ calendarId: calendar.id, userId: viewer.id, role: "viewer", acceptedAt: new Date() }).returning();
  await call(owner, "POST", `${calendarPath}/medicines`, {
    name: "Daily", doseMg: 500, boxCapacity: 30, stockAlertThreshold: 5, stock: 10,
    schedules: [{ timeOfDay: "morning", tabletCount: 1 }, { timeOfDay: "evening", tabletCount: 0.5, startDate: "2026-06-03", intervalDays: 7 }],
  });
  await call(owner, "POST", `${calendarPath}/medicines`, { name: "Untracked", schedules: [{ timeOfDay: "noon", tabletCount: 2 }] });
});

afterAll(() => pool.end());

test("the week schedule lists each intake in day and time order", async () => {
  const { weekStart, intakes } = await json(viewer, `${calendarPath}/schedule?week=2026-06-04`);
  expect(weekStart).toBe("2026-06-01");
  expect(intakes).toHaveLength(15);
  expect(intakes.slice(0, 2)).toEqual([
    expect.objectContaining({ date: "2026-06-01", timeOfDay: "morning", name: "Daily", doseMg: 500, tabletCount: 1 }),
    expect.objectContaining({ date: "2026-06-01", timeOfDay: "noon", name: "Untracked", tabletCount: 2 }),
  ]);
  expect(intakes.filter((i: any) => i.timeOfDay === "evening")).toEqual([expect.objectContaining({ date: "2026-06-03", tabletCount: 0.5 })]);
  expect((await call(stranger, "GET", `${calendarPath}/schedule?week=2026-06-04`)).status).toBe(404);
  expect((await call(viewer, "GET", `${calendarPath}/schedule`)).status).toBe(400);
});

let shareToken: string, viewerIcs: string;

test("share links are for admins; each member manages their own ICS feed", async () => {
  expect((await call(viewer, "POST", base, { kind: "share" })).status).toBe(403);
  expect((await call(owner, "POST", base, { kind: "share", expiresAt: "2020-01-01T00:00:00Z" })).status).toBe(400);
  shareToken = (await (await call(owner, "POST", base, { kind: "share" })).json()).token;
  const ownerIcs = await (await call(owner, "POST", base, { kind: "ics" })).json();
  const mine = await (await call(viewer, "POST", base, { kind: "ics" })).json();
  viewerIcs = mine.token;
  expect(shareToken).toMatch(/^[0-9a-f]{64}$/);

  expect((await json(viewer, base)).map((l: any) => l.id)).toEqual([mine.id]);
  // The owner sees the viewer's link to be able to revoke it, but not its token.
  const seenByOwner = await json(owner, base);
  expect(seenByOwner).toHaveLength(3);
  expect(seenByOwner.find((l: any) => l.id === mine.id).token).toBeNull();
  expect(seenByOwner.filter((l: any) => l.token).map((l: any) => l.id).sort()).toEqual([ownerIcs.id, seenByOwner[0].id].sort());
  expect((await call(viewer, "DELETE", `${base}/${ownerIcs.id}`)).status).toBe(404);
  expect((await call(stranger, "GET", base)).status).toBe(404);
});

test("a share link shows the calendar read-only, without stock or accounts", async () => {
  const res = await app.request(`/api/public/share/${shareToken}?week=2026-06-01`);
  expect(res.status).toBe(200);
  const shared = await res.json();
  expect(shared).toMatchObject({ name: "Linked", weekStart: "2026-06-01" });
  expect(shared.intakes).toHaveLength(15);
  expect(Object.keys(shared.medicines[0]).sort()).toEqual(["doseMg", "id", "name", "schedules"]);
  // An ICS token is not a share token, and the other way round.
  expect((await app.request(`/api/public/share/${viewerIcs}`)).status).toBe(404);
  expect((await app.request(`/api/public/ics/${shareToken}.ics`)).status).toBe(404);
  expect((await app.request("/api/public/share/unknown")).status).toBe(404);
});

test("the end of a link can be changed by its creator or an admin", async () => {
  const [own] = await json(viewer, base);
  const change = async (user: User, id: string, expiresAt: string | null) => (await call(user, "PATCH", `${base}/${id}`, { expiresAt })).status;
  expect(await change(viewer, own.id, "2020-01-01T00:00:00Z")).toBe(400);
  expect(await change(viewer, own.id, "2999-01-01T00:00:00Z")).toBe(204);
  expect((await json(viewer, base))[0].expiresAt).toBe("2999-01-01T00:00:00.000Z");
  const share = (await json(owner, base)).find((l: any) => l.kind === "share");
  expect(await change(viewer, share.id, null)).toBe(404);
  expect(await change(stranger, share.id, null)).toBe(404);
  expect(await change(owner, own.id, null)).toBe(204);
});

test("the ICS feed gives reorder reminders and records its use", async () => {
  const res = await app.request(`/api/public/ics/${viewerIcs}.ics`, { headers: { "user-agent": "Calendar/1.0" } });
  expect(res.status).toBe(200);
  expect(res.headers.get("content-type")).toBe("text/calendar; charset=utf-8");
  const feed = await res.text();
  expect(feed).toContain("X-WR-CALNAME:Linked");
  expect(feed).toContain("SUMMARY:💊 Buy again: Daily (500 mg)");
  expect(feed).not.toContain("Untracked");
  expect(await (await app.request(`/api/public/ics/fr/${viewerIcs}.ics`, { headers: { "user-agent": "Calendar/1.0" } })).text()).toContain("SUMMARY:💊 Racheter : Daily (500 mg)");
  const dates = await json(viewer, `${base}/feed`);
  expect(dates[0]).toMatchObject({ name: "Daily", doseMg: 500, date: expect.stringMatching(/^\d{4}-\d\d-\d\d$/) });
  expect(feed).toContain(`DTSTART;VALUE=DATE:${dates[0].date.replaceAll("-", "")}`);
  expect((await json(viewer, base))[0]).toMatchObject({ lastUserAgent: "Calendar/1.0", lastAccessedAt: expect.any(String) });
});

test("links stop working when revoked, when their creator is removed, and when the calendar is deleted", async () => {
  await call(owner, "DELETE", `${calendarPath}/members/${viewerMember}`);
  expect((await app.request(`/api/public/ics/${viewerIcs}.ics`)).status).toBe(404);

  const [share] = (await json(owner, base)).filter((l: any) => l.kind === "share");
  const extra = (await (await call(owner, "POST", base, { kind: "share" })).json()).token;
  expect((await call(owner, "DELETE", `${base}/${share.id}`)).status).toBe(204);
  expect((await app.request(`/api/public/share/${shareToken}`)).status).toBe(404);

  expect((await app.request(`/api/public/share/${extra}`)).status).toBe(200);
  await call(owner, "DELETE", calendarPath);
  expect((await app.request(`/api/public/share/${extra}`)).status).toBe(404);
});

test("settings are created on first use and validated", async () => {
  expect(await json(stranger, "/api/me/settings")).toEqual({ emailEnabled: true, pushEnabled: true, smsEnabled: false, phone: null, notificationTime: "08:00:00", timeZone: null, language: null, lowStockRepeat: "daily", pillboxDay: 7, momentTimes: { morning: "08:00", noon: "12:00", afternoon: "16:00", evening: "19:00", bedtime: "22:00" }, hideNames: false, tourDone: false });
  const momentTimes = { morning: "06:30", noon: "12:15", afternoon: "16:00", evening: "20:00", bedtime: "23:00" };
  expect(await (await call(stranger, "PATCH", "/api/me/settings", { momentTimes, hideNames: true })).json()).toMatchObject({ momentTimes, hideNames: true });
  // A moment without its hour could not be shown.
  for (const refused of [{ morning: "06:30" }, { ...momentTimes, noon: "24:00" }, { ...momentTimes, night: "03:00" }]) expect((await call(stranger, "PATCH", "/api/me/settings", { momentTimes: refused })).status, JSON.stringify(refused)).toBe(400);
  expect(await (await call(stranger, "PATCH", "/api/me/settings", { tourDone: true })).json()).toMatchObject({ tourDone: true });
  const res = await call(stranger, "PATCH", "/api/me/settings", { smsEnabled: true, phone: "+32470123456", notificationTime: "07:30", timeZone: "Europe/Brussels" });
  expect(await res.json()).toMatchObject({ smsEnabled: true, phone: "+32470123456", notificationTime: "07:30:00", timeZone: "Europe/Brussels", emailEnabled: true });
  for (const body of [{}, { phone: "0470123456" }, { notificationTime: "25:00" }, { timeZone: "Mars/Olympus" }, { emailEnabled: "yes" }]) {
    expect((await call(stranger, "PATCH", "/api/me/settings", body)).status, JSON.stringify(body)).toBe(400);
  }
  expect(await json(owner, "/api/me/settings")).toMatchObject({ smsEnabled: false, phone: null });
});

test("a push token follows the account signed in on the device", async () => {
  const device = { token: "ExponentPushToken[abcdefghij]", provider: "expo", platform: "ios", deviceName: "Phone" };
  expect((await call(owner, "PUT", "/api/me/devices", device)).status).toBe(204);
  expect((await call(stranger, "PUT", "/api/me/devices", device)).status).toBe(204);
  const rows = (await pool.query("select user_id from push_devices where token = $1", [device.token])).rows;
  expect(rows).toEqual([{ user_id: stranger.id }]);
  expect(await json(stranger, "/api/me/devices")).toEqual([{ name: "Phone", platform: "ios" }]);
  expect(await json(owner, "/api/me/devices")).toEqual([]);
  // The previous owner of the token cannot unregister the device any more.
  await call(owner, "DELETE", "/api/me/devices", { token: device.token });
  expect((await pool.query("select count(*)::int as n from push_devices where token = $1", [device.token])).rows[0].n).toBe(1);
  await call(stranger, "DELETE", "/api/me/devices", { token: device.token });
  expect((await pool.query("select count(*)::int as n from push_devices where token = $1", [device.token])).rows[0].n).toBe(0);
});

test("a phone is no longer reached once its sign-in has ended, even if it could not say so", async () => {
  const leaving = await signedIn("leaving@links.test");
  const device = { token: "ExponentPushToken[leaving-phone]", provider: "expo", platform: "android" };
  const count = async () => (await pool.query("select count(*)::int as n from push_devices where token = $1", [device.token])).rows[0].n;
  expect((await call(leaving, "PUT", "/api/me/devices", device)).status).toBe(204);
  expect(await count()).toBe(1);
  expect((await post("/api/auth/sign-out", {}, { ...leaving.headers, "expo-origin": "meditime://" })).status).toBe(200);
  expect(await count()).toBe(0);
});

test("the catalog is searched by name prefix or by code, wildcards being literal", async () => {
  // Another test file fills the catalog too, and files run in no guaranteed order.
  await db.delete(medicineCatalog);
  await db.insert(medicineCatalog).values([
    { name: "Dafalgan 500", cnkCode: "1234567", fmdCode: "05400000000017" },
    { name: "Dafalgan Forte", cnkCode: "7654321" },
    { name: "100% Aloe", cnkCode: "1111111" },
  ]);
  const names = async (q: string) => (await json(owner, `/api/catalog?q=${encodeURIComponent(q)}`)).map((m: any) => m.name);
  expect(await names("dafal")).toEqual(["Dafalgan 500", "Dafalgan Forte"]);
  expect(await names("05400000000017")).toEqual(["Dafalgan 500"]);
  expect(await names("7654321")).toEqual(["Dafalgan Forte"]);
  expect(await names("%%")).toEqual([]);
  expect(await names("100%")).toEqual(["100% Aloe"]);
  expect((await call(owner, "GET", "/api/catalog?q=a")).status).toBe(400);
  expect((await app.request("/api/catalog?q=dafal")).status).toBe(401);
});
