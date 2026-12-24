import { eq } from "drizzle-orm";
import { accountName } from "./db/account-name.js";
import { user } from "./db/auth-schema.js";
import type { Db } from "./db/client.js";
import { calendars, notifications } from "./db/schema.js";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/**
 * Records a notification. The names it shows are copied into it: the recipient keeps
 * reading what happened, but never learns later changes of a calendar they left.
 */
export async function notify(
  db: Db | Tx,
  values: { userId: string; type: (typeof notifications.type.enumValues)[number]; calendarId: string; actorId?: string | null; data?: Record<string, unknown> },
) {
  const [calendar] = await db.select({ name: calendars.name }).from(calendars).where(eq(calendars.id, values.calendarId));
  const [actor] = values.actorId ? await db.select({ name: accountName }).from(user).where(eq(user.id, values.actorId)) : [];
  await db.insert(notifications).values({
    ...values,
    data: { calendarName: calendar?.name ?? null, actorName: actor?.name ?? null, ...values.data },
  });
}
