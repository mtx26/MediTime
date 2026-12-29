import { eq } from "drizzle-orm";
import { afterAll, expect, test } from "vitest";
import { exportPKCS8, generateKeyPair, jwtVerify } from "jose";
import { appleClientSecret } from "../src/apple.js";
import { account, user } from "../src/db/auth-schema.js";
import { db, pool } from "../src/db/client.js";
import { createAuth } from "../src/auth.js";
import { app, lastLinkFor, post, sentEmails, signedIn } from "./helpers.js";

afterAll(() => pool.end());

const signIn = (email: string, password: string) =>
  post("/api/auth/sign-in/email", { email, password });

test("sign-up creates the account and stores a bcrypt hash", async () => {
  const res = await post("/api/auth/sign-up/email", {
    name: "New User",
    email: "new@example.org",
    password: "correct horse battery",
  });
  expect(res.status).toBe(200);

  const [created] = await db.select().from(user).where(eq(user.email, "new@example.org"));
  const [credential] = await db.select().from(account).where(eq(account.userId, created.id));
  expect(credential.password).toMatch(/^\$2[aby]\$/);
});

test("sign-in is refused until the e-mail address is confirmed, then opens a session", async () => {
  expect((await signIn("new@example.org", "correct horse battery")).status).toBe(403);

  const verified = await app.request(lastLinkFor("new@example.org"));
  expect(verified.status).toBeLessThan(400);

  const res = await signIn("new@example.org", "correct horse battery");
  expect(res.status).toBe(200);
  const cookie = res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  const session = await app.request("/api/auth/get-session", { headers: { cookie } });
  expect((await session.json()).user.email).toBe("new@example.org");
});

test("a wrong password is refused", async () => {
  expect((await signIn("new@example.org", "wrong password")).status).toBe(401);
});

test("one address is written to, and its password tried, a limited number of times", async () => {
  const ask = async (path: string, email: string, from = "192.0.2.1") => (await post(path, { email, password: "wrong password" }, { "x-forwarded-for": from })).status;
  const statuses = async (times: number, path: string, email: string) => {
    const seen = [];
    for (let i = 0; i < times; i++) seen.push(await ask(path, email));
    return seen.slice(-2);
  };
  // The same answer whether the account exists or not, whatever the case and the client.
  const reset = "/api/auth/request-password-reset", password = "/api/auth/sign-in/email";
  expect(await statuses(10, reset, "flood@auth.test")).toEqual([200, 200]);
  expect(await ask(reset, "Flood@auth.test", "192.0.2.2")).toBe(429);
  // Neither another address nor another way in is held back.
  expect(await ask(reset, "other@auth.test")).toBe(200);
  expect(await ask("/api/auth/sign-in/magic-link", "flood@auth.test")).toBe(200);
  // Failing on purpose stops whoever does it, not the owner of the account.
  expect(await statuses(31, password, "guess@auth.test")).toEqual([401, 429]);
  expect(await ask(password, "guess@auth.test", "192.0.2.2")).toBe(401);
  expect(await ask(password, `${"x".repeat(300)}@auth.test`)).toBe(400);
  expect((await post(password, { email: "guess@auth.test", password: "x".repeat(100_000) })).status).toBe(413);
}, 20_000);

test("the mobile app is recognised by its scheme, another app is refused", async () => {
  const { headers } = await signedIn("mobile@example.org");
  const signOut = (origin: string) => post("/api/auth/sign-out", {}, { ...headers, "expo-origin": origin });
  expect((await signOut("other://")).status).toBe(403);
  expect((await signOut("meditime://")).status).toBe(200);
});

test("an e-mailed sign-in link returns to the mobile app only, without the session", async () => {
  const ask = (callbackURL: string) =>
    post("/api/auth/sign-in/magic-link", { email: "mobile@example.org", callbackURL }, { "expo-origin": "meditime://" });
  expect((await ask("other://home")).status).toBe(403);
  expect((await ask("meditime://home")).status).toBe(200);

  const opened = await app.request(lastLinkFor("mobile@example.org"));
  const target = new URL(opened.headers.get("location")!);
  expect(target.protocol).toBe("meditime:");
  // Without the challenge of a phone, nothing that opens the account; with one, only a code.
  expect(target.search).toBe("?error=CHALLENGE_REQUIRED");
  await ask(`meditime://home?challenge=${"a".repeat(64)}`);
  const answered = new URL((await app.request(lastLinkFor("mobile@example.org"))).headers.get("location")!);
  expect([...answered.searchParams.keys()]).toEqual(["code"]);
  expect((await post("/api/auth/app-return", { code: answered.searchParams.get("code"), verifier: "guess" })).status).toBe(400);
});

test("someone who entered with a link can choose a password later", async () => {
  const email = "link-only@auth.test", password = "a brand new password";
  await post("/api/auth/sign-in/magic-link", { email });
  await app.request(lastLinkFor(email));
  await post("/api/auth/request-password-reset", { email, redirectTo: "/" });
  const token = lastLinkFor(email).split("/reset-password/")[1].split("?")[0];
  expect((await post("/api/auth/reset-password", { token, newPassword: password })).status).toBe(200);
  expect((await post("/api/auth/sign-in/email", { email, password })).status).toBe(200);
});

test("a name is kept on one line and short", async () => {
  const { headers } = await signedIn("name@auth.test");
  const res = await post("/api/auth/update-user", { name: ` A\nB${"x".repeat(200)}` }, { ...headers, "expo-origin": "meditime://" });
  expect(res.status).toBe(200);
  const { user } = await (await app.request("/api/auth/get-session", { headers })).json();
  expect(user.name).toBe(`A B${"x".repeat(97)}`);
});

test("the secret for Apple is a token signed with the key", async () => {
  const { privateKey, publicKey } = await generateKeyPair("ES256", { extractable: true });
  const secret = await appleClientSecret({ clientId: "org.example.web", teamId: "TEAM", keyId: "KEY", privateKey: await exportPKCS8(privateKey) });
  const { payload, protectedHeader } = await jwtVerify(secret, publicKey, { issuer: "TEAM", subject: "org.example.web", audience: "https://appleid.apple.com" });
  expect(protectedHeader).toMatchObject({ alg: "ES256", kid: "KEY" });
  // Apple refuses more than six months.
  expect(payload.exp! - payload.iat!).toBeLessThanOrEqual(15_777_000);
});

test("adding or removing a provider asks for a recent sign-in", async () => {
  const { id, headers } = await signedIn("fresh@auth.test");
  const ask = async (path: string, body: unknown) => {
    const res = await post(path, body, { ...headers, "expo-origin": "meditime://" });
    return { status: res.status, code: (await res.json()).code };
  };
  const link = () => ask("/api/auth/link-social", { provider: "google", callbackURL: "/" });
  // Just signed in: refused only because the test server has no provider.
  expect((await link()).code).toBe("PROVIDER_NOT_FOUND");
  await pool.query("update session set created_at = now() - interval '16 minutes' where user_id = $1", [id]);
  const refused = { status: 403, code: "SESSION_NOT_FRESH" };
  expect(await link()).toEqual(refused);
  expect(await ask("/api/auth/unlink-account", { accountId: id })).toEqual(refused);
});

test("the owner of an account is told when a provider is added to it", async () => {
  const email = "told@auth.test";
  const { id } = await signedIn(email);
  const { internalAdapter } = await createAuth(db, async (sent) => { sentEmails.push(sent); }).$context;
  const add = (providerId: string) => internalAdapter.createAccount({ userId: id, providerId, accountId: `${providerId}-id` });
  const last = () => sentEmails.findLast((sent) => sent.to === email)!;
  // An account opened with a provider starts with it: no warning.
  await add("google");
  expect(last().html).not.toContain("/settings/security");
  await pool.query(`update "user" set created_at = now() - interval '1 day' where id = $1`, [id]);
  await add("apple");
  expect(last().html).toContain("/settings/security");
  expect(last().html).toContain("Apple");
});
