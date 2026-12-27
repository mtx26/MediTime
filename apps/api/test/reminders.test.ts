import { beforeAll, beforeEach, expect, test } from "vitest";
import { db, pool } from "../src/db/client.js";
import { sendReminders } from "../src/jobs/reminders.js";
import { purgeSessions } from "../src/jobs/trash.js";
import { app, gonePhones, post, provider, push, sendTestEmail, sentEmails, sentPushes, signedIn } from "./helpers.js";

type User = Awaited<ReturnType<typeof signedIn>>;
let owner: User, friend: User;
const call = (user: User, method: string, path: string, body?: unknown) =>
  app.request(path, { method, headers: { ...user.headers, "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
const json = async (user: User, method: string, path: string, body?: unknown) => (await call(user, method, path, body)).json();
const settings = (user: User, body: object) => call(user, "PATCH", "/api/me/settings", body);
const options = { timeZone: "UTC", language: "en" as const, webUrl: "https://site.example", sendEmail: sendTestEmail, sendPush: push };
const at = (day: string, time = "09:00") => new Date(`${day}T${time}:00Z`);
/** Runs the job and gives what it sent to these two accounts only: other test files have accounts too. */
async function pass(now: Date) {
  const emails = sentEmails.length, pushes = sentPushes.length;
  await sendReminders(db, now, options);
  const mine = ["owner@reminders.test", "friend@reminders.test"];
  return { emails: sentEmails.slice(emails).filter((e) => mine.includes(e.to)), pushes: sentPushes.slice(pushes).filter((p) => p.tokens.some((token) => token.includes("reminders"))) };
}
/** A new session for an account that exists. */
async function signedInAgain(email: string) {
  const res = await post("/api/auth/sign-in/email", { email, password: "correct horse battery" });
  return { headers: { cookie: res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ") } };
}
const phone = (user: User, name: string) => call(user, "PUT", "/api/me/devices", { token: `ExponentPushToken[reminders-${name}]`, provider: "expo", platform: "ios" });

let calendarId: string, lowId: string;
beforeAll(async () => {
  [owner, friend] = await Promise.all([signedIn("owner@reminders.test"), signedIn("friend@reminders.test")]);
  calendarId = (await json(owner, "POST", "/api/calendars", { name: "Papi <b>" })).id;
  const add = (name: string, stock: number) => json(owner, "POST", `/api/calendars/${calendarId}/medicines`, { name, doseMg: 20, stock, boxCapacity: 30, stockAlertThreshold: 5, schedules: [{ timeOfDay: "morning", tabletCount: 1 }] });
  lowId = (await add("Atorvastatine", 4)).id;
  await add("Bisoprolol", 25);
  await phone(owner, "owner");
  // No pillbox reminder in these first tests, and French for the owner.
  await settings(owner, { language: "fr", lowStockRepeat: "once", pillboxDay: null, notificationTime: "08:00", timeZone: "UTC" });
});
beforeEach(() => { provider.down = false; gonePhones.clear(); });

test("a low stock is told once, from the reminder time, by push and by e-mail, in the account's language", async () => {
  // Before the hour the person chose: nothing.
  expect(await pass(at("2032-01-05", "07:59"))).toEqual({ emails: [], pushes: [] });
  const told = await pass(at("2032-01-05", "08:01"));
  expect(told.pushes).toEqual([{ tokens: ["ExponentPushToken[reminders-owner]"], push: { title: "À racheter : Papi <b>", body: "Atorvastatine 20 mg : il en reste 4.", url: `/calendar/${calendarId}/stock-alerts` } }]);
  expect(told.emails).toHaveLength(1);
  expect(told.emails[0].subject).toBe("À racheter : Papi <b>");
  expect(told.emails[0].html).toContain(`https://site.example/fr/calendar/${calendarId}/stock-alerts`);
  // A name is never read as HTML.
  expect(told.emails[0].html).not.toContain("<b>");
  expect(told.emails[0].text).toContain("Atorvastatine 20 mg : il en reste 4.");
  // Later that day, the next day, a month later: told once is told.
  for (const day of ["2032-01-05", "2032-01-06", "2032-02-06"]) expect((await pass(at(day, "20:00"))).pushes).toEqual([]);
});

test("each account chooses how often: every day, every week, or again after buying", async () => {
  await settings(owner, { lowStockRepeat: "daily" });
  expect((await pass(at("2032-03-01"))).pushes).toHaveLength(1);
  expect((await pass(at("2032-03-01", "15:00"))).pushes).toHaveLength(0);
  expect((await pass(at("2032-03-02"))).pushes).toHaveLength(1);
  await settings(owner, { lowStockRepeat: "weekly" });
  for (const day of ["2032-03-03", "2032-03-08"]) expect((await pass(at(day))).pushes, day).toHaveLength(0);
  expect((await pass(at("2032-03-09"))).pushes).toHaveLength(1);
  // Bought again, then low again: a new alert, even for someone told only once.
  await settings(owner, { lowStockRepeat: "once" });
  await call(owner, "POST", `/api/calendars/${calendarId}/medicines/${lowId}/stock`, { reason: "refill", delta: 30 });
  expect((await pass(at("2032-03-10"))).pushes).toHaveLength(0);
  await call(owner, "POST", `/api/calendars/${calendarId}/medicines/${lowId}/stock`, { reason: "correction", delta: -31 });
  expect((await pass(at("2032-03-11"))).pushes.map(({ push: p }) => p.body)).toEqual(["Atorvastatine 20 mg : il en reste 3."]);
});

test("switches are obeyed, a failed send is tried again, a removed application is forgotten", async () => {
  // A member in another time zone and language, with e-mail only.
  const invited = await json(owner, "POST", `/api/calendars/${calendarId}/members`, { email: "friend@reminders.test", role: "editor", language: "en" });
  await call(friend, "POST", `/api/invitations/${invited.id}/accept`);
  await phone(friend, "friend");
  await settings(friend, { language: "de", lowStockRepeat: "once", pushEnabled: false, pillboxDay: null, notificationTime: "08:00", timeZone: "Pacific/Auckland" });
  // 20:30 UTC is 09:30 the next morning in Auckland; the owner was already told.
  const first = await pass(at("2032-03-11", "20:30"));
  expect(first.pushes).toEqual([]);
  expect(first.emails.map((e) => [e.to, e.subject])).toEqual([["friend@reminders.test", "Nachkaufen: Papi <b>"]]);

  // The owner's stock gets low again while the e-mail provider is down and the phone is gone.
  await call(owner, "POST", `/api/calendars/${calendarId}/medicines/${lowId}/stock`, { reason: "refill", delta: 30 });
  await pass(at("2032-03-12"));
  await call(owner, "POST", `/api/calendars/${calendarId}/medicines/${lowId}/stock`, { reason: "correction", delta: -30 });
  await settings(owner, { pushEnabled: false });
  provider.down = true;
  expect((await pass(at("2032-03-13"))).emails).toEqual([]);
  provider.down = false;
  // The next pass of the same day sends what did not get through.
  expect((await pass(at("2032-03-13", "09:05"))).emails.map((e) => e.to)).toEqual(["owner@reminders.test"]);

  await settings(owner, { pushEnabled: true, lowStockRepeat: "daily" });
  gonePhones.add("ExponentPushToken[reminders-owner]");
  await pass(at("2032-03-14"));
  expect((await pool.query("select count(*)::int as n from push_devices where token = $1", ["ExponentPushToken[reminders-owner]"])).rows[0].n).toBe(0);
  await settings(owner, { lowStockRepeat: "once" });
});

test("a reminder that cannot be written down does not leave, or it would at every pass", async () => {
  await pool.query("create function refuse() returns trigger language plpgsql as $$ begin raise exception 'full'; end $$");
  // This calendar only: other test files send reminders in the same database.
  await pool.query(`create trigger refuse before insert on reminders for each row when (new.calendar_id = '${calendarId}') execute function refuse()`);
  await settings(owner, { lowStockRepeat: "daily", emailEnabled: true });
  const mine = () => sentEmails.filter((e) => e.to === "owner@reminders.test").length, before = mine();
  try { for (const time of ["09:00", "09:05"]) await expect(pass(at("2032-03-16", time))).rejects.toThrow(); }
  finally { await pool.query("drop function refuse cascade"); }
  expect(mine()).toBe(before);
  // Written down again, it leaves.
  expect((await pass(at("2032-03-16", "09:10"))).emails).toHaveLength(1);
  await settings(owner, { lowStockRepeat: "once" });
});

test("a phone is not sent the names of medicines someone hides; the e-mail still has them", async () => {
  await phone(owner, "owner");
  await settings(owner, { lowStockRepeat: "daily", hideNames: true });
  const told = await pass(at("2032-03-17"));
  await settings(owner, { lowStockRepeat: "once", hideNames: false });
  expect(told.pushes.map(({ push: p }) => p.body)).toEqual(["Médicaments à racheter : 1."]);
  expect(told.emails[0].text).toContain("Atorvastatine 20 mg");
});

test("the pillbox is recalled on the day it is prepared, while it is not filled, to those who can fill it", async () => {
  await phone(owner, "owner");
  // 2032-04-05 is a Monday.
  await settings(owner, { pillboxDay: 1 });
  await settings(friend, { pillboxDay: 1, pushEnabled: true, timeZone: "UTC" });
  await call(owner, "PATCH", `/api/calendars/${calendarId}/members/${(await json(owner, "GET", `/api/calendars/${calendarId}/members`)).find((m: { role: string }) => m.role !== "owner").id}`, { role: "viewer" });
  expect((await pass(at("2032-04-04"))).pushes.filter(({ push: p }) => p.url.includes("pillbox"))).toEqual([]);
  const monday = (await pass(at("2032-04-05"))).pushes.filter(({ push: p }) => p.url.includes("pillbox"));
  // Only the owner: a viewer cannot fill a pillbox.
  expect(monday).toEqual([{ tokens: ["ExponentPushToken[reminders-owner]"], push: { title: "Pilulier à remplir", body: "Papi <b>, semaine du 5 avril.", url: `/calendar/${calendarId}/pillbox?week=2032-04-05` } }]);
  expect((await pass(at("2032-04-05", "18:00"))).pushes).toEqual([]);
  // The next Monday, already filled: nothing.
  expect((await call(owner, "POST", `/api/calendars/${calendarId}/pillbox`, { week: "2032-04-12" })).status).toBeLessThan(300);
  expect((await pass(at("2032-04-12"))).pushes.filter(({ push: p }) => p.url.includes("pillbox"))).toEqual([]);
  // Someone who prepares it on Sunday is told of the week that starts the next day.
  await settings(owner, { pillboxDay: 7 });
  expect((await pass(at("2032-04-18"))).pushes.filter(({ push: p }) => p.url.includes("pillbox")).map(({ push: p }) => p.url)).toEqual([`/calendar/${calendarId}/pillbox?week=2032-04-19`]);
});

test("on Sunday the pillbox recalled is always the one of the week that starts the next day", async () => {
  const recalled = async (now: Date) => (await pass(now)).pushes.map(({ push: p }) => p.url).filter((url) => url.includes("pillbox"));
  const page = (week: string) => `/calendar/${calendarId}/pillbox?week=${week}`;
  // 2032-06-07 is a Monday. That week is recalled, and nobody fills it.
  await settings(owner, { pillboxDay: 1 });
  expect(await recalled(at("2032-06-07"))).toEqual([page("2032-06-07")]);
  await settings(owner, { pillboxDay: 7 });
  expect(await recalled(at("2032-06-13"))).toEqual([page("2032-06-14")]);
  expect(await recalled(at("2032-06-13", "18:00"))).toEqual([]);
  // Sunday where the person lives, still Saturday for the server.
  await settings(owner, { timeZone: "Pacific/Auckland" });
  expect(await recalled(at("2032-06-19", "21:00"))).toEqual([page("2032-06-21")]);
  await settings(owner, { timeZone: "UTC" });
  // The next week already filled: the one that ends today is not recalled instead.
  expect((await call(owner, "POST", `/api/calendars/${calendarId}/pillbox`, { week: "2032-06-28" })).status).toBeLessThan(300);
  expect(await recalled(at("2032-06-27"))).toEqual([]);
  // Nor when nothing is to be taken in the next one.
  const short = (await json(owner, "POST", "/api/calendars", { name: "Court" })).id;
  await call(owner, "PATCH", `/api/calendars/${short}`, { stockDecrement: "pillbox" });
  await json(owner, "POST", `/api/calendars/${short}/medicines`, { name: "Cure", stock: 30, boxCapacity: 30, stockAlertThreshold: 5, schedules: [{ timeOfDay: "evening", tabletCount: 1, endDate: "2032-07-11" }] });
  expect(await recalled(at("2032-07-11"))).toEqual([page("2032-07-12")]);
  await call(owner, "DELETE", `/api/calendars/${short}`);
  await settings(owner, { pillboxDay: null });
});

test("a phone whose sign-in has ended receives nothing, and an end date far away costs nothing", async () => {
  await settings(owner, { lowStockRepeat: "daily", pillboxDay: null });
  // A treatment said to end in the year 9999 is not walked day by day.
  await json(owner, "POST", `/api/calendars/${calendarId}/medicines`, { name: "Sans fin", stock: 1, boxCapacity: 30, stockAlertThreshold: 5, schedules: [{ timeOfDay: "noon", tabletCount: 1, endDate: "9999-12-31" }] });
  const started = Date.now();
  const toOwner = (sent: Awaited<ReturnType<typeof pass>>) => sent.pushes.filter(({ tokens }) => tokens.includes("ExponentPushToken[reminders-owner]"));
  expect(toOwner(await pass(at("2032-05-03")))).toHaveLength(1);
  expect(Date.now() - started).toBeLessThan(5000);
  // The session that registered the phone expires: the phone is no longer written to.
  await pool.query(`update session set expires_at = '2020-01-01' where id in (select session_id from push_devices where token = $1)`, ["ExponentPushToken[reminders-owner]"]);
  const later = await pass(at("2032-05-04"));
  expect(toOwner(later)).toEqual([]);
  expect(later.emails.map((e) => e.to)).toContain("owner@reminders.test");
  // The real present: only sign-ins that truly ended go, not those of the other test files.
  expect(await purgeSessions(db, new Date())).toBeGreaterThan(0);
  expect((await pool.query("select count(*)::int as n from push_devices where token = $1", ["ExponentPushToken[reminders-owner]"])).rows[0].n).toBe(0);
  // Signed in again for the tests that follow.
  owner = { ...owner, ...(await signedInAgain("owner@reminders.test")) };
  await phone(owner, "owner");
  await settings(owner, { lowStockRepeat: "once" });
});

test("an invitation reaches the phones of the account invited", async () => {
  const other = (await json(friend, "POST", "/api/calendars", { name: "Autre" })).id;
  const before = sentPushes.length;
  const invited = await json(friend, "POST", `/api/calendars/${other}/members`, { email: "owner@reminders.test", role: "viewer", language: "en" });
  await expect.poll(() => sentPushes.length).toBe(before + 1);
  expect(sentPushes.at(-1)).toEqual({ tokens: ["ExponentPushToken[reminders-owner]"], push: { title: "Nouvelle invitation", body: "friend@reminders.test vous invite à suivre un calendrier de médicaments.", url: `/accept-invite?invitation=${invited.id}` } });
});
