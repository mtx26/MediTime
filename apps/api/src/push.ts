import { and, eq, gt, inArray } from "drizzle-orm";
import { config } from "./config.js";
import type { Db } from "./db/client.js";
import { session } from "./db/auth-schema.js";
import { pushDevices } from "./db/schema.js";

/** `url` is the page of the application that touching the notification opens. */
export type Push = { title: string; body: string; url: string };
/** Sends to these phones and returns the tokens that no longer exist. */
export type SendPush = (tokens: string[], push: Push) => Promise<string[]>;

/** Expo's push service, which reaches iPhones and Android phones alike. */
export const sendPush: SendPush = async (tokens, { title, body, url }) => {
  const gone: string[] = [];
  // The service takes a hundred messages at a time.
  for (let start = 0; start < tokens.length; start += 100) {
    const batch = tokens.slice(start, start + 100);
    const res = await fetch("https://exp.host/--/api/v2/push/send", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json", ...(config.expoAccessToken && { Authorization: `Bearer ${config.expoAccessToken}` }) },
      body: JSON.stringify(batch.map((to) => ({ to, title, body, sound: "default", channelId: "default", data: { url } }))),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) throw new Error(`Expo push answered ${res.status}`);
    const { data } = await res.json() as { data: { status: string; details?: { error?: string } }[] };
    // An application that was removed: its token will never work again.
    data.forEach((ticket, index) => { if (ticket.details?.error === "DeviceNotRegistered") gone.push(batch[index]); });
  }
  return gone;
};

/** Notifies every phone of an account, and forgets those that are gone. Returns how many were written to. */
export async function pushTo(db: Db, send: SendPush, userId: string, push: Push) {
  // Only phones whose sign-in still stands. One carried over from the previous version has
  // none: nobody is known to be signed in on it, so nothing about a treatment goes there.
  const devices = await db.select({ token: pushDevices.token }).from(pushDevices)
    .innerJoin(session, eq(session.id, pushDevices.sessionId))
    .where(and(eq(pushDevices.userId, userId), eq(pushDevices.provider, "expo"), gt(session.expiresAt, new Date())));
  if (devices.length === 0) return 0;
  const gone = await send(devices.map(({ token }) => token), push);
  if (gone.length > 0) await db.delete(pushDevices).where(inArray(pushDevices.token, gone));
  return devices.length - gone.length;
}
