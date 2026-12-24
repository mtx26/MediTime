import { zValidator } from "@hono/zod-validator";
import { and, eq, isNull, or, sql } from "drizzle-orm";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import { type Env, requireRole } from "../access.js";
import { user } from "../db/auth-schema.js";
import type { Db } from "../db/client.js";
import { calendarMembers, calendars, notifications } from "../db/schema.js";

const grantable = z.enum(["viewer", "editor", "admin"]);
const memberParam = z.object({ memberId: z.uuid() });

const memberFields = {
  id: calendarMembers.id, userId: calendarMembers.userId, role: calendarMembers.role,
  acceptedAt: calendarMembers.acceptedAt, name: user.name, image: user.image,
  // The address the invitation was sent to, or the account's own.
  email: sql<string>`coalesce(${user.email}, ${calendarMembers.invitedEmail})`,
};

async function memberOf(db: Db, calendarId: string, memberId: string) {
  const [member] = await db.select().from(calendarMembers)
    .where(and(eq(calendarMembers.id, memberId), eq(calendarMembers.calendarId, calendarId)));
  if (!member) throw new HTTPException(404, { message: "not_found" });
  return member;
}

/** Sharing of one calendar, mounted under `/calendars/:calendarId/members`. */
export const memberRoutes = new Hono<Env>()
  .get("/", requireRole("viewer"), async (c) =>
    c.json(await c.get("db").select(memberFields).from(calendarMembers)
      .leftJoin(user, eq(user.id, calendarMembers.userId))
      .where(eq(calendarMembers.calendarId, c.req.param("calendarId")!))
      .orderBy(calendarMembers.createdAt)),
  )
  // Invites an e-mail address; the person accepts from their own account.
  .post("/", requireRole("admin"), zValidator("json", z.object({ email: z.email().max(254).toLowerCase(), role: grantable })), async (c) => {
    const { email, role } = c.req.valid("json");
    const calendarId = c.req.param("calendarId")!;
    const db = c.get("db");
    const [account] = await db.select({ id: user.id }).from(user).where(eq(user.email, email));
    const [existing] = await db.select({ id: calendarMembers.id }).from(calendarMembers).where(and(
      eq(calendarMembers.calendarId, calendarId),
      or(eq(sql`lower(${calendarMembers.invitedEmail})`, email), account ? eq(calendarMembers.userId, account.id) : undefined),
    ));
    if (existing) throw new HTTPException(409, { message: "already_member" });
    const [created] = await db.transaction(async (tx) => {
      const rows = await tx.insert(calendarMembers)
        .values({ calendarId, userId: account?.id, invitedEmail: email, role, invitedBy: c.get("userId") })
        .returning({ id: calendarMembers.id });
      if (account) {
        await tx.insert(notifications).values({ userId: account.id, type: "invitation_received", calendarId, actorId: c.get("userId") });
      }
      return rows;
    });
    return c.json({ id: created.id, userId: account?.id ?? null, role, acceptedAt: null, email }, 201);
  })
  .patch("/:memberId", requireRole("admin"), zValidator("param", memberParam), zValidator("json", z.object({ role: grantable })), async (c) => {
    const member = await memberOf(c.get("db"), c.req.param("calendarId")!, c.req.valid("param").memberId);
    if (member.role === "owner") throw new HTTPException(403, { message: "forbidden" });
    await c.get("db").update(calendarMembers).set(c.req.valid("json")).where(eq(calendarMembers.id, member.id));
    return c.body(null, 204);
  })
  // An admin removes someone; any member removes themselves (leaves). The owner stays.
  .delete("/:memberId", requireRole("viewer"), zValidator("param", memberParam), async (c) => {
    const calendarId = c.req.param("calendarId")!;
    const db = c.get("db");
    const member = await memberOf(db, calendarId, c.req.valid("param").memberId);
    const leaving = member.userId === c.get("userId");
    if (member.role === "owner" || (!leaving && !["admin", "owner"].includes(c.get("role")))) {
      throw new HTTPException(403, { message: "forbidden" });
    }
    await db.transaction(async (tx) => {
      await tx.delete(calendarMembers).where(eq(calendarMembers.id, member.id));
      if (leaving) {
        const [owner] = await tx.select({ userId: calendarMembers.userId }).from(calendarMembers)
          .where(and(eq(calendarMembers.calendarId, calendarId), eq(calendarMembers.role, "owner")));
        await tx.insert(notifications).values({ userId: owner.userId!, type: "member_left", calendarId, actorId: member.userId });
      } else if (member.userId) {
        await tx.insert(notifications).values({ userId: member.userId, type: "member_removed", calendarId, actorId: c.get("userId") });
      }
    });
    return c.body(null, 204);
  });

/**
 * Invitations waiting for the signed-in user: addressed to their account, or to their
 * e-mail address once it is confirmed (an unconfirmed address proves nothing).
 */
const mine = (userId: string) => and(
  isNull(calendarMembers.acceptedAt),
  isNull(calendars.deletedAt),
  or(
    eq(calendarMembers.userId, userId),
    sql`${calendarMembers.userId} is null and lower(${calendarMembers.invitedEmail}) = (select lower(email) from "user" where id = ${userId} and email_verified)`,
  ),
);

async function pending(db: Db, userId: string, memberId: string) {
  const [invitation] = await db
    .select({ id: calendarMembers.id, calendarId: calendarMembers.calendarId, invitedBy: calendarMembers.invitedBy })
    .from(calendarMembers).innerJoin(calendars, eq(calendars.id, calendarMembers.calendarId))
    .where(and(eq(calendarMembers.id, memberId), mine(userId)));
  if (!invitation) throw new HTTPException(404, { message: "not_found" });
  return invitation;
}

export const invitationRoutes = new Hono<Env>()
  .get("/", async (c) =>
    c.json(await c.get("db")
      .select({ id: calendarMembers.id, calendarId: calendars.id, calendarName: calendars.name, role: calendarMembers.role, invitedBy: user.name, createdAt: calendarMembers.createdAt })
      .from(calendarMembers).innerJoin(calendars, eq(calendars.id, calendarMembers.calendarId))
      .leftJoin(user, eq(user.id, calendarMembers.invitedBy))
      .where(mine(c.get("userId")))
      .orderBy(calendarMembers.createdAt)),
  )
  .post("/:memberId/accept", zValidator("param", memberParam), async (c) => {
    const userId = c.get("userId");
    const invitation = await pending(c.get("db"), userId, c.req.valid("param").memberId);
    await c.get("db").transaction(async (tx) => {
      await tx.update(calendarMembers).set({ userId, acceptedAt: new Date() }).where(eq(calendarMembers.id, invitation.id));
      if (invitation.invitedBy) {
        await tx.insert(notifications).values({ userId: invitation.invitedBy, type: "invitation_accepted", calendarId: invitation.calendarId, actorId: userId });
      }
    });
    return c.body(null, 204);
  })
  .post("/:memberId/decline", zValidator("param", memberParam), async (c) => {
    const userId = c.get("userId");
    const invitation = await pending(c.get("db"), userId, c.req.valid("param").memberId);
    await c.get("db").transaction(async (tx) => {
      await tx.delete(calendarMembers).where(eq(calendarMembers.id, invitation.id));
      if (invitation.invitedBy) {
        await tx.insert(notifications).values({ userId: invitation.invitedBy, type: "invitation_declined", calendarId: invitation.calendarId, actorId: userId });
      }
    });
    return c.body(null, 204);
  });
