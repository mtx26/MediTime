import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { afterAll, expect, test } from "vitest";
import { createApp } from "../src/app.js";
import { createAuth } from "../src/auth.js";
import { user } from "../src/db/auth-schema.js";
import { db, pool } from "../src/db/client.js";
import { calendarMembers, calendars, medicines, medicineSchedules, stockMovements } from "../src/db/schema.js";
import { app } from "./helpers.js";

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

test("the data model refuses inconsistent rows", async () => {
  const [owner] = await db.insert(user).values({ name: "O", email: "owner@model.test" }).returning();
  const [other] = await db.insert(user).values({ name: "P", email: "other@model.test" }).returning();
  const [calendar] = await db.insert(calendars).values({ name: "Model" }).returning();
  await db.insert(calendarMembers).values({ calendarId: calendar.id, userId: owner.id, role: "owner" });

  // A calendar has exactly one owner, and a person appears once per calendar.
  await expect(db.insert(calendarMembers).values({ calendarId: calendar.id, userId: other.id, role: "owner" })).rejects.toThrow();
  await expect(db.insert(calendarMembers).values({ calendarId: calendar.id, userId: owner.id, role: "viewer" })).rejects.toThrow();
  // A member is a person or an invited address.
  await expect(db.insert(calendarMembers).values({ calendarId: calendar.id, role: "viewer" })).rejects.toThrow();

  const [medicine] = await db.insert(medicines).values({ calendarId: calendar.id, name: "Test" }).returning();
  await expect(db.insert(medicineSchedules).values({ medicineId: medicine.id, timeOfDay: "morning", intervalDays: 0, tabletCount: 1 })).rejects.toThrow();
  await expect(db.insert(medicineSchedules).values({ medicineId: medicine.id, timeOfDay: "morning", tabletCount: 1, startDate: "2026-02-01", endDate: "2026-01-01" })).rejects.toThrow();
  await expect(db.insert(stockMovements).values({ medicineId: medicine.id, delta: 0, reason: "correction" })).rejects.toThrow();
});

test("the stock of a medicine is the sum of its movements, half tablets included", async () => {
  const [calendar] = await db.insert(calendars).values({ name: "Stock" }).returning();
  const [medicine] = await db.insert(medicines).values({ calendarId: calendar.id, name: "Half" }).returning();
  await db.insert(stockMovements).values([
    { medicineId: medicine.id, delta: 30, reason: "initial" },
    { medicineId: medicine.id, delta: -0.5, reason: "daily_intake" },
    { medicineId: medicine.id, delta: -0.5, reason: "daily_intake" },
    { medicineId: medicine.id, delta: -0.1, reason: "correction" },
  ]);
  const [{ stock }] = await db
    .select({ stock: sql<string>`sum(${stockMovements.delta})` })
    .from(stockMovements)
    .where(eq(stockMovements.medicineId, medicine.id));
  expect(Number(stock)).toBe(28.9);
});

test("deleting a calendar removes everything that belongs to it", async () => {
  const [calendar] = await db.insert(calendars).values({ name: "Gone" }).returning();
  const [medicine] = await db.insert(medicines).values({ calendarId: calendar.id, name: "Gone" }).returning();
  await db.insert(stockMovements).values({ medicineId: medicine.id, delta: 5, reason: "initial" });
  await db.delete(calendars).where(eq(calendars.id, calendar.id));
  expect(await db.select().from(stockMovements).where(eq(stockMovements.medicineId, medicine.id))).toHaveLength(0);
});

test("the sign-in page can ask, without an account, which providers are set up", async () => {
  const res = await app.request("/api/public/sign-in-providers");
  expect([res.status, await res.json()]).toEqual([200, []]);
});

test("the mobile application can ask, without an account, whether it is too old", async () => {
  const res = await app.request("/api/public/mobile");
  expect([res.status, await res.json()]).toEqual([200, { minimumVersion: null, iosUrl: null, androidUrl: null }]);
});
