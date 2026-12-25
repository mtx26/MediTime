import { createApp } from "../src/app.js";
import { createAuth } from "../src/auth.js";
import { db } from "../src/db/client.js";
import type { Email } from "../src/email.js";
import type { Push, SendPush } from "../src/push.js";

export const sentEmails: Email[] = [];
/** Set to make the provider fail. */
export const provider = { down: false };
const send = async (email: Email) => {
  if (provider.down) throw new Error("down");
  sentEmails.push(email);
};
/** What would have gone to phones. Tokens listed in `gonePhones` answer that their application was removed. */
export const sentPushes: { tokens: string[]; push: Push }[] = [];
export const gonePhones = new Set<string>();
export const push: SendPush = async (tokens, message) => {
  sentPushes.push({ tokens, push: message });
  return tokens.filter((token) => gonePhones.has(token));
};
export const app = createApp(db, createAuth(db, send), undefined, send, push);
export { send as sendTestEmail };

export const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  app.request(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });

/** Link carried by the last e-mail sent to this address, as a path the app can serve. */
export function lastLinkFor(to: string): string {
  const email = sentEmails.findLast((e) => e.to === to);
  const url = new URL(/href="([^"]+)"/.exec(email!.html)![1].replaceAll("&amp;", "&"));
  return url.pathname + url.search;
}

/** Creates a confirmed account and returns its id and the headers of a signed-in request. */
export async function signedIn(email: string) {
  const password = "correct horse battery";
  await post("/api/auth/sign-up/email", { name: email.split("@")[0], email, password });
  await app.request(lastLinkFor(email));
  const res = await post("/api/auth/sign-in/email", { email, password });
  const cookie = res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  const { user } = await res.json();
  return { id: user.id as string, headers: { cookie } };
}
