import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { afterAll, expect, test } from "vitest";
import { createApp } from "../src/app.js";
import { db, pool } from "../src/db/client.js";
import { calendars, calendarSettings, users } from "../src/db/schema.js";

afterAll(() => pool.end());

test("status answers ok when the database is reachable", async () => {
  const res = await createApp(db).request("/status");
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ status: "ok" });
});

test("status answers 503 when the database is unreachable", async () => {
  const deadPool = new pg.Pool({
    connectionString: "postgres://nobody:x@127.0.0.1:1/none",
    connectionTimeoutMillis: 500,
  });
  const res = await createApp(drizzle(deadPool) as never).request("/status");
  expect(res.status).toBe(503);
  await deadPool.end();
});

test("migrations create the 14 tables of the current schema", async () => {
  const { rows } = await db.execute(
    sql`select count(*)::int as n from pg_tables where schemaname = 'public'`,
  );
  expect(rows[0].n).toBe(14);
});

test("creating a calendar still creates its settings row (trigger kept)", async () => {
  const [user] = await db
    .insert(users)
    .values({ id: crypto.randomUUID(), email: "a@example.org" })
    .returning();
  const [calendar] = await db
    .insert(calendars)
    .values({ ownerUid: user.id, name: "Test" })
    .returning();
  const settings = await db.select().from(calendarSettings);
  expect(settings.map((s) => s.calendarId)).toEqual([calendar.id]);
});
