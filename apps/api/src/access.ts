import { and, eq, isNotNull, isNull } from "drizzle-orm";
import { createMiddleware } from "hono/factory";
import { HTTPException } from "hono/http-exception";
import type { Auth } from "./auth.js";
import type { Db } from "./db/client.js";
import { calendarMembers, calendars } from "./db/schema.js";
import type { SendEmail } from "./email.js";
import type { SendPush } from "./push.js";

export type Role = (typeof calendarMembers.role.enumValues)[number];
const rank: Record<Role, number> = { viewer: 0, editor: 1, admin: 2, owner: 3 };

export type Env = {
  Variables: { db: Db; sendEmail: SendEmail; sendPush: SendPush; userId: string; sessionId: string; role: Role };
};

/** Requires a signed-in user and exposes its id to the routes. */
export const requireUser = (auth: Auth) =>
  createMiddleware<Env>(async (c, next) => {
    const session = await auth.api.getSession({ headers: c.req.raw.headers });
    if (!session) throw new HTTPException(401, { message: "unauthenticated" });
    // Invitations are matched on the e-mail address: an unconfirmed one proves nothing.
    if (!session.user.emailVerified) throw new HTTPException(403, { message: "email_not_verified" });
    c.set("userId", session.user.id);
    c.set("sessionId", session.session.id);
    await next();
  });

/**
 * Role of a user on a calendar, or null. An invitation not accepted yet gives no role.
 * `inTrash` selects calendars waiting in the trash instead of live ones.
 */
export async function roleOn(db: Db, calendarId: string, userId: string, inTrash = false): Promise<Role | null> {
  const [member] = await db
    .select({ role: calendarMembers.role })
    .from(calendarMembers)
    .innerJoin(calendars, eq(calendars.id, calendarMembers.calendarId))
    .where(and(
      eq(calendarMembers.calendarId, calendarId),
      eq(calendarMembers.userId, userId),
      isNotNull(calendarMembers.acceptedAt),
      inTrash ? isNotNull(calendars.deletedAt) : isNull(calendars.deletedAt),
    ));
  return member?.role ?? null;
}

/**
 * Guards a route with a `:calendarId` parameter. A calendar the user cannot see
 * answers 404, like one that does not exist: its existence is not disclosed.
 */
export const requireRole = (minimum: Role, options: { inTrash?: boolean } = {}) =>
  createMiddleware<Env>(async (c, next) => {
    const calendarId = c.req.param("calendarId") ?? "";
    // A malformed id cannot match anything; answering here avoids a database error.
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(calendarId);
    const role = isUuid ? await roleOn(c.get("db"), calendarId, c.get("userId"), options.inTrash) : null;
    if (!role) throw new HTTPException(404, { message: "not_found" });
    if (rank[role] < rank[minimum]) throw new HTTPException(403, { message: "forbidden" });
    c.set("role", role);
    await next();
  });
