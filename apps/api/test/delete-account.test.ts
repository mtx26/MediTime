import { readdir } from "node:fs/promises";
import { expect, test } from "vitest";
import { config } from "../src/config.js";
import { pool } from "../src/db/client.js";
import { avatarsIn } from "../src/routes/photo.js";
import { app, lastLinkFor, post, sentEmails, signedIn } from "./helpers.js";

type User = Awaited<ReturnType<typeof signedIn>>;
// The address of the API itself is a trusted origin: it stands for the web client here.
const origin = "http://localhost:3000";
const call = (user: User, method: string, path: string, body?: unknown) =>
  app.request(path, { method, headers: { ...user.headers, origin, "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
const count = async (sql: string, values: unknown[]) => (await pool.query(`select count(*)::int as n from ${sql}`, values)).rows[0].n as number;

test("an account is deleted only by its owner confirming, signed in, from the e-mailed link", async () => {
  const [leaving, friend] = await Promise.all([signedIn("leaving@delete.test"), signedIn("friend@delete.test")]);
  const own = await (await call(leaving, "POST", "/api/calendars", { name: "Mine" })).json();
  await call(leaving, "POST", `/api/calendars/${own.id}/members`, { email: "friend@delete.test", role: "editor", language: "en" });
  const theirs = await (await call(friend, "POST", "/api/calendars", { name: "Theirs" })).json();
  const invited = await (await call(friend, "POST", `/api/calendars/${theirs.id}/members`, { email: "leaving@delete.test", role: "viewer", language: "en" })).json();
  await call(leaving, "POST", `/api/invitations/${invited.id}/accept`);
  await call(friend, "PATCH", `/api/calendars/${theirs.id}/members/${invited.id}`, { role: "admin" });
  const link = async (kind: string) => (await (await call(leaving, "POST", `/api/calendars/${theirs.id}/links`, { kind })).json()).token as string;
  const addresses = [`/api/public/share/${await link("share")}`, `/api/public/ics/en/${await link("ics")}.ics`];
  await call(leaving, "POST", `/api/calendars/${theirs.id}/members`, { email: "third@delete.test", role: "viewer", language: "en" });
  const reached = () => Promise.all(addresses.map(async (path) => (await app.request(path)).status));
  expect(await reached()).toEqual([200, 200]);
  // A picture sent the way the clients do: it lands where the server keeps them.
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]).toString("base64");
  const { image } = await (await call(leaving, "PUT", "/api/me/photo", { data: jpeg })).json();
  const photo = (image as string).split("/").pop()!;
  const pictures = () => readdir(avatarsIn(config.uploadDir));
  expect(await pictures()).toContain(photo);

  // Asking sends the link, written in the language of the page it comes back to.
  expect((await call(leaving, "POST", "/api/auth/delete-user", { callbackURL: `${origin}/fr/delete-account` })).status).toBe(200);
  expect(sentEmails.findLast((e) => e.to === "leaving@delete.test")!.subject).toBe("Supprimer votre compte MediTime");
  // Opening it, as a mail scanner would, deletes nothing: it leads to the page that confirms.
  const opened = await app.request(lastLinkFor("leaving@delete.test"));
  const page = new URL(opened.headers.get("location")!);
  expect(page.origin + page.pathname).toBe(`${origin}/fr/delete-account`);
  const token = page.searchParams.get("token")!;
  expect(await count(`"user" where id = $1`, [leaving.id])).toBe(1);
  // A link never leads outside the known clients.
  expect((await app.request(lastLinkFor("leaving@delete.test").replace(encodeURIComponent(origin), encodeURIComponent("https://evil.example")))).status).toBe(403);
  // Someone else holding the link cannot use it, and it works once.
  expect((await call(friend, "POST", "/api/auth/delete-user", { token })).status).toBe(404);
  expect(await count(`"user" where id = $1`, [leaving.id])).toBe(1);

  // A new link, since that attempt used the first one up.
  await call(leaving, "POST", "/api/auth/delete-user", { callbackURL: `${origin}/fr/delete-account` });
  const again = new URL((await app.request(lastLinkFor("leaving@delete.test"))).headers.get("location")!).searchParams.get("token")!;
  expect((await call(leaving, "POST", "/api/auth/delete-user", { token: again })).status).toBe(200);

  expect(await count(`"user" where id = $1`, [leaving.id])).toBe(0);
  expect((await call(leaving, "GET", "/api/calendars")).status).toBe(401);
  // What the person owned is gone for everyone; what others own only loses that person.
  expect(await count("calendars where id = $1", [own.id])).toBe(0);
  expect((await call(friend, "GET", `/api/calendars/${own.id}`)).status).toBe(404);
  expect(await (await call(friend, "GET", `/api/calendars/${theirs.id}/members`)).json()).toHaveLength(1);
  // Neither the links nor the invitations they made give access any more.
  expect(await reached()).toEqual([404, 404]);
  expect(await pictures()).not.toContain(photo);
});

test("the link of an application carries a code, never the token", async () => {
  const phone = await signedIn("phone@delete.test");
  const headers = { ...phone.headers, "expo-origin": "meditime://" };
  expect((await post("/api/auth/delete-user", { callbackURL: `meditime://delete-account?challenge=${"a".repeat(64)}&lang=de` }, headers)).status).toBe(200);
  expect(sentEmails.findLast((e) => e.to === "phone@delete.test")!.subject).toBe("Ihr MediTime-Konto löschen");
  const target = new URL((await app.request(lastLinkFor("phone@delete.test"))).headers.get("location")!);
  expect(target.protocol).toBe("meditime:");
  expect([...target.searchParams.keys()]).toEqual(["code"]);
});
