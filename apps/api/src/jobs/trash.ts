import { and, isNotNull, lt } from "drizzle-orm";
import { session } from "../db/auth-schema.js";
import type { Db } from "../db/client.js";
import { calendars, medicines } from "../db/schema.js";

/**
 * Sign-ins that ended by themselves: the library only removes one when its holder comes back.
 * The phones they registered go with them (`on delete cascade`).
 */
export async function purgeSessions(db: Db, now: Date) {
  return (await db.delete(session).where(lt(session.expiresAt, now)).returning({ id: session.id })).length;
}

/** Erases for good what has waited in the trash longer than people are told they can get it back. */
export async function purgeTrash(db: Db, now: Date, retentionDays: number) {
  const before = new Date(now.getTime() - retentionDays * 86_400_000);
  // Everything a calendar or a medicine holds goes with it (`on delete cascade`).
  const gone = await db.delete(calendars).where(and(isNotNull(calendars.deletedAt), lt(calendars.deletedAt, before))).returning({ id: calendars.id });
  const boxes = await db.delete(medicines).where(and(isNotNull(medicines.deletedAt), lt(medicines.deletedAt, before))).returning({ id: medicines.id });
  return { calendars: gone.length, medicines: boxes.length };
}
