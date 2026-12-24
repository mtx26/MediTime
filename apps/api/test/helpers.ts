import { createApp } from "../src/app.js";
import { createAuth } from "../src/auth.js";
import { db } from "../src/db/client.js";
import type { Email } from "../src/email.js";

export const sentEmails: Email[] = [];
export const app = createApp(db, createAuth(db, async (email) => {
    sentEmails.push(email);
  }));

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
