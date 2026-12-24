import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { afterAll, expect, test } from "vitest";
import { account, user } from "../src/db/auth-schema.js";
import { db, pool } from "../src/db/client.js";
import { migrateSupabaseAuth } from "../src/db/migrate-supabase-auth.js";
import { users } from "../src/db/schema.js";
import { app, lastLinkFor, post } from "./helpers.js";

afterAll(() => pool.end());

const signIn = (email: string, password: string) =>
  post("/api/auth/sign-in/email", { email, password });

test("sign-up creates the account, its profile row, and stores a bcrypt hash", async () => {
  const res = await post("/api/auth/sign-up/email", {
    name: "New User",
    email: "new@example.org",
    password: "correct horse battery",
  });
  expect(res.status).toBe(200);

  const [created] = await db.select().from(user).where(eq(user.email, "new@example.org"));
  const [profile] = await db.select().from(users).where(eq(users.id, created.id));
  expect(profile).toMatchObject({ email: "new@example.org", displayName: "New User" });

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

test("accounts migrated from Supabase keep their id, password and OAuth identities", async () => {
  const id = "11111111-1111-4111-8111-111111111111";
  const deletedId = "22222222-2222-4222-8222-222222222222";
  await pool.query(`
    create schema auth;
    create table auth.users (id uuid primary key, email text, encrypted_password text,
      email_confirmed_at timestamptz, raw_user_meta_data jsonb, created_at timestamptz default now(),
      updated_at timestamptz default now(), deleted_at timestamptz, is_anonymous boolean default false);
    create table auth.identities (user_id uuid, provider text, provider_id text, identity_data jsonb,
      created_at timestamptz default now(), updated_at timestamptz default now());`);
  await pool.query(
    `insert into auth.users (id, email, encrypted_password, email_confirmed_at, raw_user_meta_data, deleted_at) values
       ($1, 'old@example.org', $2, now(), '{"full_name": "Old User"}', null),
       ($3, 'gone@example.org', $2, now(), '{}', now())`,
    [id, await bcrypt.hash("supabase password", 10), deletedId],
  );
  await pool.query(
    `insert into auth.identities (user_id, provider, provider_id, identity_data) values
       ($1, 'email', 'email-identity', '{}'), ($1, 'google', 'google-sub', '{}'), ($1, 'azure', null, '{"sub": "azure-sub"}'),
       ($2, 'google', 'gone-sub', '{}')`,
    [id, deletedId],
  );

  expect(await migrateSupabaseAuth(pool, pool)).toEqual({ users: 1, accounts: 3 });
  expect(await migrateSupabaseAuth(pool, pool)).toEqual({ users: 0, accounts: 0 });

  const [profile] = await db.select().from(users).where(eq(users.id, id));
  expect(profile).toMatchObject({ email: "old@example.org", displayName: "Old User" });

  const accounts = await db.select().from(account).where(eq(account.userId, id));
  expect(accounts.map((a) => `${a.providerId}:${a.accountId}`).sort()).toEqual(
    [`credential:${id}`, "google:google-sub", "microsoft:azure-sub"].sort(),
  );

  expect((await signIn("old@example.org", "supabase password")).status).toBe(200);
  expect((await signIn("old@example.org", "something else")).status).toBe(401);
  expect((await signIn("gone@example.org", "supabase password")).status).toBe(401);
});
