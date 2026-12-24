import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { afterAll, expect, test } from "vitest";
import { createApp } from "../src/app.js";
import { createAuth } from "../src/auth.js";
import { user as authUser } from "../src/db/auth-schema.js";
import { db, pool } from "../src/db/client.js";
import { calendars, calendarSettings, users } from "../src/db/schema.js";

afterAll(() => pool.end());

test("status answers ok when the database is reachable", async () => {
  const res = await createApp(db, createAuth(db)).request("/status");
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ status: "ok" });
});

test("status answers 503 when the database is unreachable", async () => {
  const deadPool = new pg.Pool({
    connectionString: "postgres://nobody:x@127.0.0.1:1/none",
    connectionTimeoutMillis: 500,
  });
  const res = await createApp(drizzle(deadPool) as never, createAuth(db)).request("/status");
  expect(res.status).toBe(503);
  await deadPool.end();
});

test("migrations create the 14 application tables and the 4 auth tables", async () => {
  const { rows } = await db.execute(
    sql`select count(*)::int as n from pg_tables where schemaname = 'public'`,
  );
  expect(rows[0].n).toBe(18);
});

test("creating a calendar still creates its settings row (trigger kept)", async () => {
  const [account] = await db
    .insert(authUser)
    .values({ name: "A", email: "a@example.org" })
    .returning();
  const [user] = await db
    .insert(users)
    .values({ id: account.id, email: account.email })
    .returning();
  const [calendar] = await db
    .insert(calendars)
    .values({ ownerUid: user.id, name: "Test" })
    .returning();
  const settings = await db
    .select()
    .from(calendarSettings)
    .where(eq(calendarSettings.calendarId, calendar.id));
  expect(settings).toHaveLength(1);
});
