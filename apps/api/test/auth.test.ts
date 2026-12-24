import { eq } from "drizzle-orm";
import { afterAll, expect, test } from "vitest";
import { exportPKCS8, generateKeyPair, jwtVerify } from "jose";
import { appleClientSecret } from "../src/apple.js";
import { account, user } from "../src/db/auth-schema.js";
import { db, pool } from "../src/db/client.js";
import { app, lastLinkFor, post, signedIn } from "./helpers.js";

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

test("the mobile app is recognised by its scheme, another app is refused", async () => {
  const { headers } = await signedIn("mobile@example.org");
  const signOut = (origin: string) => post("/api/auth/sign-out", {}, { ...headers, "expo-origin": origin });
  expect((await signOut("other://")).status).toBe(403);
  expect((await signOut("meditime://")).status).toBe(200);
});

test("an e-mailed sign-in link hands the session to the mobile app only", async () => {
  const ask = (callbackURL: string) =>
    post("/api/auth/sign-in/magic-link", { email: "mobile@example.org", callbackURL }, { "expo-origin": "meditime://" });
  expect((await ask("other://home")).status).toBe(403);
  expect((await ask("meditime://home")).status).toBe(200);

  const opened = await app.request(lastLinkFor("mobile@example.org"));
  const target = new URL(opened.headers.get("location")!);
  expect(target.protocol).toBe("meditime:");
  expect(target.searchParams.get("cookie")).toContain("session_token");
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
