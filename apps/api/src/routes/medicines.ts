import { zValidator } from "@hono/zod-validator";
import { and, desc, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import { type Env, requireRole } from "../access.js";
import type { Db } from "../db/client.js";
import { medicineSchedules, medicines, stockMovements } from "../db/schema.js";

const day = z.iso.date();
const tablets = z.number().positive().max(9999).multipleOf(0.01);
const schedule = z
  .object({
    timeOfDay: z.enum(medicineSchedules.timeOfDay.enumValues),
    intervalDays: z.number().int().min(1).max(365).default(1),
    tabletCount: tablets,
    startDate: day.nullable().default(null),
    endDate: day.nullable().default(null),
  })
  .refine((s) => !s.startDate || !s.endDate || s.endDate >= s.startDate, "endDate before startDate");
const medicine = z.object({
  name: z.string().trim().min(1).max(200).regex(/^[^\x00-\x1f\x7f]*$/),
  doseMg: z.number().positive().max(100_000).multipleOf(0.001).nullable(),
  boxCapacity: z.number().int().min(0).max(10_000),
  stockAlertThreshold: z.number().int().min(0).max(10_000),
  fmdCode: z.string().trim().max(64).nullable(),
});
const uuid = z.object({ medicineId: z.uuid() });

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/** Medicines of a calendar with their schedules and current stock (the sum of their movements). */
export async function listMedicines(db: Db | Tx, calendarId: string, options: { inTrash?: boolean; id?: string } = {}) {
  const rows = await db
    .select({
      id: medicines.id, name: medicines.name, doseMg: medicines.doseMg, boxCapacity: medicines.boxCapacity,
      stockAlertThreshold: medicines.stockAlertThreshold, fmdCode: medicines.fmdCode, deletedAt: medicines.deletedAt,
      // Written out by hand: Drizzle drops table names in selected fields, which made both ids ambiguous.
      stock: sql<number>`coalesce((select sum(m.delta) from stock_movements m where m.medicine_id = "medicines"."id"), 0)::float`,
    })
    .from(medicines)
    .where(and(
      eq(medicines.calendarId, calendarId),
      options.inTrash ? isNotNull(medicines.deletedAt) : isNull(medicines.deletedAt),
      options.id ? eq(medicines.id, options.id) : undefined,
    ))
    .orderBy(medicines.name);
  if (rows.length === 0) return [];
  const schedules = await db
    .select()
    .from(medicineSchedules)
    .where(inArray(medicineSchedules.medicineId, rows.map((r) => r.id)))
    .orderBy(medicineSchedules.createdAt);
  return rows.map((row) => ({
    ...row,
    schedules: schedules
      .filter((s) => s.medicineId === row.id)
      .map(({ id, timeOfDay, intervalDays, tabletCount, startDate, endDate }) => ({ id, timeOfDay, intervalDays, tabletCount, startDate, endDate })),
  }));
}

async function one(db: Db | Tx, calendarId: string, id: string, inTrash = false) {
  const [found] = await listMedicines(db, calendarId, { id, inTrash });
  if (!found) throw new HTTPException(404, { message: "not_found" });
  return found;
}

export const medicineRoutes = new Hono<Env>()
  .get("/", requireRole("viewer"), zValidator("query", z.object({ trash: z.enum(["true", "false"]).optional() })), async (c) =>
    c.json(await listMedicines(c.get("db"), c.req.param("calendarId")!, { inTrash: c.req.valid("query").trash === "true" })),
  )
  .post(
    "/",
    requireRole("editor"),
    zValidator("json", medicine.partial().required({ name: true }).extend({ schedules: z.array(schedule).max(20).default([]), stock: tablets.optional() })),
    async (c) => {
      const { schedules, stock, ...values } = c.req.valid("json");
      const calendarId = c.req.param("calendarId")!;
      const created = await c.get("db").transaction(async (tx) => {
        const [row] = await tx.insert(medicines).values({ ...values, calendarId }).returning();
        if (schedules.length) await tx.insert(medicineSchedules).values(schedules.map((s) => ({ ...s, medicineId: row.id })));
        if (stock) await tx.insert(stockMovements).values({ medicineId: row.id, delta: stock, reason: "initial", createdBy: c.get("userId") });
        return one(tx, calendarId, row.id);
      });
      return c.json(created, 201);
    },
  )
  // Schedules are edited with their medicine: when given, the list replaces the previous one.
  .patch(
    "/:medicineId",
    requireRole("editor"),
    zValidator("param", uuid),
    zValidator("json", medicine.partial().extend({ schedules: z.array(schedule).max(20).optional() }).refine((v) => Object.keys(v).length > 0)),
    async (c) => {
      const { schedules, ...values } = c.req.valid("json");
      const calendarId = c.req.param("calendarId")!;
      const { medicineId } = c.req.valid("param");
      const updated = await c.get("db").transaction(async (tx) => {
        await one(tx, calendarId, medicineId);
        if (Object.keys(values).length) await tx.update(medicines).set(values).where(eq(medicines.id, medicineId));
        if (schedules) {
          await tx.delete(medicineSchedules).where(eq(medicineSchedules.medicineId, medicineId));
          if (schedules.length) await tx.insert(medicineSchedules).values(schedules.map((s) => ({ ...s, medicineId })));
        }
        return one(tx, calendarId, medicineId);
      });
      return c.json(updated);
    },
  )
  .delete("/:medicineId", requireRole("editor"), zValidator("param", uuid), async (c) => {
    const { medicineId } = c.req.valid("param");
    await one(c.get("db"), c.req.param("calendarId")!, medicineId);
    await c.get("db").update(medicines).set({ deletedAt: new Date() }).where(eq(medicines.id, medicineId));
    return c.body(null, 204);
  })
  .post("/:medicineId/restore", requireRole("editor"), zValidator("param", uuid), async (c) => {
    const { medicineId } = c.req.valid("param");
    await one(c.get("db"), c.req.param("calendarId")!, medicineId, true);
    await c.get("db").update(medicines).set({ deletedAt: null }).where(eq(medicines.id, medicineId));
    return c.body(null, 204);
  })
  .get("/:medicineId/stock", requireRole("viewer"), zValidator("param", uuid), async (c) => {
    const { medicineId } = c.req.valid("param");
    await one(c.get("db"), c.req.param("calendarId")!, medicineId);
    const movements = await c.get("db")
      .select({ id: stockMovements.id, delta: stockMovements.delta, reason: stockMovements.reason, createdBy: stockMovements.createdBy, createdAt: stockMovements.createdAt })
      .from(stockMovements)
      .where(eq(stockMovements.medicineId, medicineId))
      .orderBy(desc(stockMovements.id))
      .limit(200);
    return c.json(movements);
  })
  // A refill adds tablets; a correction sets the record straight in either direction.
  .post(
    "/:medicineId/stock",
    requireRole("editor"),
    zValidator("param", uuid),
    zValidator("json", z.discriminatedUnion("reason", [
      z.object({ reason: z.literal("refill"), delta: tablets }),
      z.object({ reason: z.literal("correction"), delta: z.number().min(-9999).max(9999).multipleOf(0.01).refine((d) => d !== 0) }),
    ])),
    async (c) => {
      const { medicineId } = c.req.valid("param");
      const calendarId = c.req.param("calendarId")!;
      await one(c.get("db"), calendarId, medicineId);
      await c.get("db").insert(stockMovements).values({ ...c.req.valid("json"), medicineId, createdBy: c.get("userId") });
      return c.json(await one(c.get("db"), calendarId, medicineId), 201);
    },
  );
