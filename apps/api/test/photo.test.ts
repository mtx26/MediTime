import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test, vi } from "vitest";

// A directory of its own, set before the application reads its configuration.
const uploads = mkdtempSync(join(tmpdir(), "meditime-uploads-"));
vi.stubEnv("UPLOAD_DIR", uploads);
const { app, signedIn } = await import("./helpers.js");
const { pool } = await import("../src/db/client.js");

type User = Awaited<ReturnType<typeof signedIn>>;
let user: User;
const stored = () => readdirSync(join(uploads, "avatars"));
const send = (bytes: number[] | Buffer) =>
  app.request("/api/me/photo", {
    method: "PUT", headers: { ...user.headers, "Content-Type": "application/json" },
    body: JSON.stringify({ data: Buffer.from(bytes).toString("base64") }),
  });
const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3];
const jpeg = [0xff, 0xd8, 0xff, 0xe0, 4, 5, 6];

beforeAll(async () => { user = await signedIn("user@photo.test"); });
afterAll(async () => { await pool.end(); rmSync(uploads, { recursive: true, force: true }); });

test("a picture is stored, served, and replaces the previous one", async () => {
  const first = (await (await send(png)).json()).image as string;
  expect(first).toMatch(new RegExp(`/api/public/avatars/${user.id}\\.[0-9a-f-]{36}\\.png$`));
  const served = await app.request(new URL(first).pathname);
  expect(served.status).toBe(200);
  expect(served.headers.get("content-type")).toBe("image/png");
  expect([...new Uint8Array(await served.arrayBuffer())]).toEqual(png);

  const second = (await (await send(jpeg)).json()).image as string;
  expect(second).toMatch(/\.jpg$/);
  expect(stored()).toEqual([second.split("/").at(-1)]);
  expect((await app.request(new URL(first).pathname)).status).toBe(404);
  const session = await (await app.request("/api/auth/get-session", { headers: user.headers })).json();
  expect(session.user.image).toBe(second);
});

test("only real images of a supported format are accepted", async () => {
  const before = stored();
  for (const bytes of [[0x25, 0x50, 0x44, 0x46], [0x3c, 0x73, 0x76, 0x67], [0x4d, 0x5a, 0x90], []]) {
    expect((await send(bytes)).status).toBe(400);
  }
  expect((await send(Buffer.concat([Buffer.from(png), Buffer.alloc(2_200_000)]))).status).toBe(400);
  expect((await app.request("/api/me/photo", { method: "PUT", headers: { "Content-Type": "application/json" }, body: "{}" })).status).toBe(401);
  expect(stored()).toEqual(before);
});

test("nothing outside the pictures can be read through the public route", async () => {
  for (const path of ["..%2F..%2Fpackage.json", "%2Fetc%2Fpasswd", "x.png", "00000000-0000-4000-8000-000000000000.00000000-0000-4000-8000-000000000000.svg"]) {
    expect((await app.request(`/api/public/avatars/${path}`)).status, path).toBe(404);
  }
});

test("a user can neither point their picture elsewhere nor make the server delete someone else's", async () => {
  const other = await signedIn("other@photo.test");
  const sendAs = (who: User, bytes: number[]) => app.request("/api/me/photo", {
    method: "PUT", headers: { ...who.headers, "Content-Type": "application/json" }, body: JSON.stringify({ data: Buffer.from(bytes).toString("base64") }),
  });
  const mine = (await (await send(png)).json()).image as string;
  const theirs = (await (await sendAs(other, jpeg)).json()).image as string;

  // The account update of the auth library takes a name, never a picture.
  const update = (body: unknown) => app.request("/api/auth/update-user", {
    method: "POST", headers: { ...other.headers, "Content-Type": "application/json", "expo-origin": "meditime://" }, body: JSON.stringify(body),
  });
  expect((await update({ name: "Hijack", image: mine })).status).toBe(400);
  expect((await update({ name: "Renamed" })).status).toBe(200);
  const session = await (await app.request("/api/auth/get-session", { headers: other.headers })).json();
  expect(session.user).toMatchObject({ name: "Renamed", image: theirs });

  await app.request("/api/me/photo", { method: "DELETE", headers: other.headers });
  expect((await app.request(new URL(mine).pathname)).status).toBe(200);
  expect((await app.request(new URL(theirs).pathname)).status).toBe(404);
});

test("a picture address given at sign-up is ignored", async () => {
  const { post, lastLinkFor } = await import("./helpers.js");
  const account = { name: "Tracker", email: "tracker@photo.test", password: "correct horse battery", image: "https://tracker.example/pixel.png" };
  expect((await post("/api/auth/sign-up/email", account)).status).toBe(200);
  await app.request(lastLinkFor(account.email));
  const res = await post("/api/auth/sign-in/email", { email: account.email, password: account.password });
  expect((await res.json()).user.image).toBeNull();
});

test("simultaneous uploads leave exactly one picture, the one the account points to", async () => {
  const results = await Promise.all([png, jpeg, png, jpeg].map(async (bytes) => (await send(bytes)).json()));
  const session = await (await app.request("/api/auth/get-session", { headers: user.headers })).json();
  expect(stored().filter((name) => name.startsWith(user.id))).toEqual([session.user.image.split("/").at(-1)]);
  expect(results.map((r: { image: string }) => r.image)).toContain(session.user.image);
});

test("removing the picture deletes the file", async () => {
  const res = await app.request("/api/me/photo", { method: "DELETE", headers: user.headers });
  expect(res.status).toBe(204);
  expect(stored().filter((name) => name.startsWith(user.id))).toEqual([]);
  const session = await (await app.request("/api/auth/get-session", { headers: user.headers })).json();
  expect(session.user.image).toBeNull();
});
