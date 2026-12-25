import { zValidator } from "@hono/zod-validator";
import { and, eq, isNull, or, sql } from "drizzle-orm";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import { type Env, requireRole } from "../access.js";
import { config } from "../config.js";
import { user } from "../db/auth-schema.js";
import { accountName } from "../db/account-name.js";
import type { Db } from "../db/client.js";
import { calendarLinks, calendarMembers, calendars, userSettings } from "../db/schema.js";
import { linkEmail } from "../email.js";
import { hourlyLimiter } from "../hourly-limiter.js";
import { notify } from "../notify.js";
import { pushTo } from "../push.js";
import { languages, textsIn, toLanguage } from "../texts.js";

const mayInvite = hourlyLimiter(config.invitationsPerHour);
// Whoever sends them: inviting and cancelling again must not flood an address.
const mayWriteTo = hourlyLimiter(3);
const grantable = z.enum(["viewer", "editor", "admin"]);
const memberParam = z.object({ memberId: z.uuid() });

// Until an invitation is accepted, only the address it was sent to is shown: whether an
// account exists behind it, and its name, are not disclosed to the calendar.
const accepted = sql`${calendarMembers.acceptedAt} is not null`;
const memberFields = {
  id: calendarMembers.id, role: calendarMembers.role, acceptedAt: calendarMembers.acceptedAt,
  userId: sql<string | null>`case when ${accepted} then ${calendarMembers.userId} end`,
  name: sql<string | null>`case when ${accepted} then ${user.name} end`,
  image: sql<string | null>`case when ${accepted} then ${user.image} end`,
  email: sql<string>`case when ${accepted} then ${user.email} else coalesce(${calendarMembers.invitedEmail}, ${user.email}) end`,
};

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
/** Invitations sent by someone who can no longer invite must not be acceptable any more. */
const cancelInvitationsFrom = (tx: Tx, calendarId: string, userId: string) =>
  tx.delete(calendarMembers).where(and(
    eq(calendarMembers.calendarId, calendarId), eq(calendarMembers.invitedBy, userId), isNull(calendarMembers.acceptedAt),
  ));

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
  .post("/", requireRole("admin"), zValidator("json", z.object({ email: z.email().max(254).toLowerCase(), role: grantable, language: z.enum(languages).default("en") })), async (c) => {
    const { email, role, language } = c.req.valid("json");
    const calendarId = c.req.param("calendarId")!;
    const db = c.get("db");
    const [account] = await db.select({ id: user.id }).from(user).where(and(eq(user.email, email), eq(user.emailVerified, true)));
    const [existing] = await db.select({ id: calendarMembers.id }).from(calendarMembers).where(and(
      eq(calendarMembers.calendarId, calendarId),
      or(eq(sql`lower(${calendarMembers.invitedEmail})`, email), account ? eq(calendarMembers.userId, account.id) : undefined),
    ));
    if (existing) throw new HTTPException(409, { message: "already_member" });
    if (!mayInvite(c.get("userId"))) throw new HTTPException(429, { message: "too_many_invitations" });
    const [created] = await db.transaction(async (tx) => {
      const rows = await tx.insert(calendarMembers)
        .values({ calendarId, userId: account?.id, invitedEmail: email, role, invitedBy: c.get("userId") })
        .returning({ id: calendarMembers.id });
      if (account) await notify(tx, { userId: account.id, type: "invitation_received", calendarId, actorId: c.get("userId") });
      return rows;
    });
    // On the phones of an account that exists, in the language it uses. Never awaited by the
    // answer, and never a reason to fail: the invitation is there.
    if (account) {
      void (async () => {
        const [invitee] = await db.select({ pushEnabled: userSettings.pushEnabled, language: userSettings.language }).from(userSettings).where(eq(userSettings.userId, account.id));
        if (invitee && !invitee.pushEnabled) return;
        const [inviter] = await db.select({ name: accountName }).from(user).where(eq(user.id, c.get("userId")));
        const text = textsIn(invitee?.language ? toLanguage(invitee.language) : language);
        await pushTo(db, c.get("sendPush"), account.id, { title: text("invited_title"), body: text("invited_text", { from: inviter.name ?? "" }), url: `/accept-invite?invitation=${created.id}` });
      })().catch((error: unknown) => console.error("Invitation push not sent:", error instanceof Error ? error.message : error));
    }
    // The invitation stands without its e-mail: it also shows in the account of that address.
    const emailed = mayWriteTo(email) && await (async () => {
      const [inviter] = await db.select({ email: user.email }).from(user).where(eq(user.id, c.get("userId")));
      const url = `${config.webUrl}/${language}/accept-invite?invitation=${created.id}`;
      // Only the inviter's confirmed address: names are free text, which must not be sent to
      // strangers in our name, and that of a calendar says whose treatment it is.
      await c.get("sendEmail")(linkEmail(email, "invitation", url, { from: inviter.email }));
      return true;
    })().catch((error: unknown) => { console.error("Invitation e-mail not sent:", error); return false; });
    return c.json({ id: created.id, role, acceptedAt: null, userId: null, name: null, image: null, email, emailed }, 201);
  })
  .patch("/:memberId", requireRole("admin"), zValidator("param", memberParam), zValidator("json", z.object({ role: grantable })), async (c) => {
    const member = await memberOf(c.get("db"), c.req.param("calendarId")!, c.req.valid("param").memberId);
    if (member.role === "owner") throw new HTTPException(403, { message: "forbidden" });
    const { role } = c.req.valid("json");
    await c.get("db").transaction(async (tx) => {
      await tx.update(calendarMembers).set({ role }).where(eq(calendarMembers.id, member.id));
      if (role !== "admin" && member.userId) {
        await cancelInvitationsFrom(tx, member.calendarId, member.userId);
        // Share links are an admin's power; their own ICS feed stays.
        await tx.delete(calendarLinks).where(and(
          eq(calendarLinks.calendarId, member.calendarId), eq(calendarLinks.createdBy, member.userId), eq(calendarLinks.kind, "share"),
        ));
      }
    });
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
      // Links are credentials: those of someone who lost access must stop working.
      if (member.userId) {
        await cancelInvitationsFrom(tx, calendarId, member.userId);
        await tx.delete(calendarLinks).where(and(eq(calendarLinks.calendarId, calendarId), eq(calendarLinks.createdBy, member.userId)));
      }
      if (leaving) {
        const [owner] = await tx.select({ userId: calendarMembers.userId }).from(calendarMembers)
          .where(and(eq(calendarMembers.calendarId, calendarId), eq(calendarMembers.role, "owner")));
        await notify(tx, { userId: owner.userId!, type: "member_left", calendarId, actorId: member.userId });
      } else if (member.userId) {
        await notify(tx, { userId: member.userId, type: "member_removed", calendarId, actorId: c.get("userId") });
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
      .select({ id: calendarMembers.id, calendarId: calendars.id, calendarName: calendars.name, role: calendarMembers.role, invitedBy: accountName, createdAt: calendarMembers.createdAt })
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
        await notify(tx, { userId: invitation.invitedBy, type: "invitation_accepted", calendarId: invitation.calendarId, actorId: userId });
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
        await notify(tx, { userId: invitation.invitedBy, type: "invitation_declined", calendarId: invitation.calendarId, actorId: userId });
      }
    });
    return c.body(null, 204);
  });
