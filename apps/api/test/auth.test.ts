import { eq } from "drizzle-orm";
import { afterAll, expect, test } from "vitest";
import { account, user } from "../src/db/auth-schema.js";
import { db, pool } from "../src/db/client.js";
import { app, lastLinkFor, post } from "./helpers.js";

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
