import { zValidator } from "@hono/zod-validator";
import { and, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import { type Env, requireRole } from "../access.js";
import { calendarMembers, calendars } from "../db/schema.js";
import { medicineRoutes } from "./medicines.js";
import { linkRoutes } from "./links.js";
import { memberRoutes } from "./members.js";
import { scheduleRoutes } from "./schedule.js";
import { missedRoutes } from "./missed.js";
import { pillboxRoutes } from "./pillbox.js";

// Names end up in e-mails, feeds and file names: no control characters.
const name = z.string().trim().min(1).max(100).regex(/^[^\x00-\x1f\x7f]*$/);
const fields = { id: calendars.id, name: calendars.name, stockDecrement: calendars.stockDecrement, role: calendarMembers.role, deletedAt: calendars.deletedAt };

export const calendarRoutes = new Hono<Env>()
  // Calendars the user owns or has accepted; `?trash=true` lists the owner's trash.
  .get("/", zValidator("query", z.object({ trash: z.enum(["true", "false"]).optional() })), async (c) => {
    const inTrash = c.req.valid("query").trash === "true";
    const rows = await c.get("db")
      .select(fields)
      .from(calendars)
      .innerJoin(calendarMembers, eq(calendarMembers.calendarId, calendars.id))
      .where(and(
        eq(calendarMembers.userId, c.get("userId")),
        isNotNull(calendarMembers.acceptedAt),
        inTrash ? and(isNotNull(calendars.deletedAt), eq(calendarMembers.role, "owner")) : isNull(calendars.deletedAt),
      ))
      .orderBy(calendars.name);
    return c.json(rows);
  })
  .post("/", zValidator("json", z.object({ name })), async (c) => {
    const userId = c.get("userId");
    const calendar = await c.get("db").transaction(async (tx) => {
      const [created] = await tx.insert(calendars).values(c.req.valid("json")).returning();
      await tx.insert(calendarMembers).values({ calendarId: created.id, userId, role: "owner", acceptedAt: new Date() });
      return created;
    });
    return c.json({ id: calendar.id, name: calendar.name, stockDecrement: calendar.stockDecrement, role: "owner" as const, deletedAt: null }, 201);
  })
  .get("/:calendarId", requireRole("viewer"), async (c) => {
    const [calendar] = await c.get("db").select().from(calendars).where(eq(calendars.id, c.req.param("calendarId")));
    return c.json({ id: calendar.id, name: calendar.name, stockDecrement: calendar.stockDecrement, role: c.get("role"), deletedAt: null });
  })
  .patch(
    "/:calendarId",
    requireRole("admin"),
    zValidator("json", z.object({ name, stockDecrement: z.enum(calendars.stockDecrement.enumValues) }).partial().refine((v) => Object.keys(v).length > 0)),
    async (c) => {
      const values = c.req.valid("json");
      const [calendar] = await c.get("db").update(calendars)
        // Days are counted from the moment a calendar follows them: none from before the change.
        .set({ ...values, ...(values.stockDecrement && { stockDecreasedThrough: sql`case when ${calendars.stockDecrement} = ${values.stockDecrement} then ${calendars.stockDecreasedThrough} end` }) })
        .where(eq(calendars.id, c.req.param("calendarId"))).returning();
      return c.json({ id: calendar.id, name: calendar.name, stockDecrement: calendar.stockDecrement, role: c.get("role"), deletedAt: null });
    },
  )
  // Moves the calendar to the trash; a scheduled job erases it after the retention delay.
  .delete("/:calendarId", requireRole("owner"), async (c) => {
    await c.get("db").update(calendars).set({ deletedAt: new Date() }).where(eq(calendars.id, c.req.param("calendarId")));
    return c.body(null, 204);
  })
  .post("/:calendarId/restore", requireRole("owner", { inTrash: true }), async (c) => {
    await c.get("db").update(calendars).set({ deletedAt: null }).where(eq(calendars.id, c.req.param("calendarId")));
    return c.body(null, 204);
  })
  .route("/:calendarId/medicines", medicineRoutes)
  .route("/:calendarId/missed-intakes", missedRoutes)
  .route("/:calendarId/pillbox", pillboxRoutes)
  .route("/:calendarId/members", memberRoutes)
  .route("/:calendarId/links", linkRoutes)
  .route("/:calendarId", scheduleRoutes);
