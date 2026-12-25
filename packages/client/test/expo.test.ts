import { createHash, randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { app, lastLinkFor, sentEmails } from "../../../apps/api/test/helpers";
import { createExpoClient } from "../src/expo";

beforeAll(() => void vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => app.request(new Request(input, init))));
afterAll(() => void vi.unstubAllGlobals());

function phone() {
  const kept = new Map<string, string>();
  const storage = {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    getItemAsync: async (key: string) => kept.get(key) ?? null,
    setItemAsync: async (key: string, value: string) => void kept.set(key, value),
  };
  return createExpoClient({
    baseUrl: "http://localhost:3000", scheme: "meditime", storage,
    crypto: { randomUUID, sha256: async (text) => createHash("sha256").update(text).digest("hex") },
    language: () => "fr",
    openBrowser: async () => ({ type: "cancel" }),
  });
}
type Phone = ReturnType<typeof phone>;

const follow = async (email: string) => (await app.request(lastLinkFor(email))).headers.get("location")!;
/** Address the e-mailed link sends the phone to. */
async function linkFor(email: string, { auth, returnTo }: Phone) {
  expect((await auth.signIn.magicLink({ email, callbackURL: await returnTo("login") })).error).toBeNull();
  return follow(email);
}

it("opens the account the phone asked a link for, once", async () => {
  const mine = phone();
  const url = await linkFor("phone@client.test", mine);
  expect(url).toMatch(/^meditime:\/\/login\?code=[0-9a-f]{64}$/);
  expect(await mine.openSession(url)).toBe(true);
  expect(await mine.queryClient.fetchQuery(mine.queries.calendars())).toEqual([]);
  expect(await mine.openSession(url)).toBe(false);
});

it("receives its e-mails in the language of the application", async () => {
  const mine = phone();
  await linkFor("langue@client.test", mine);
  expect(sentEmails.filter(({ to }) => to === "langue@client.test").pop()!.subject).toBe("Votre lien de connexion MediTime");
});

it("links a provider only for a recent sign-in, and says why it was refused", async () => {
  const mine = phone();
  await mine.openSession(await linkFor("link@client.test", mine));
  expect(await mine.linkWith("unknown", "settings/linked")).toMatchObject({ error: { status: expect.any(Number) as number } });
});

it("gives nothing to another application that receives the address, nor to a phone sent someone else's", async () => {
  const mine = phone(), other = phone();
  await other.returnTo("login");
  expect(await other.openSession(await linkFor("victim@client.test", mine))).toBe(false);
  expect(await other.openSession("meditime://login?error=INVALID_TOKEN")).toBe(false);
  expect(await other.openSession("meditime://login?cookie=better-auth.session_token%3Dforged")).toBe(false);
  await expect(other.queryClient.fetchQuery(other.queries.calendars())).rejects.toMatchObject({ statusCode: 401 });
});

it("receives a password reset the same way", async () => {
  const mine = phone(), email = "reset@client.test", newPassword = "a brand new password";
  await mine.openSession(await linkFor(email, mine));
  await mine.auth.signOut();
  await mine.auth.requestPasswordReset({ email, redirectTo: await mine.returnTo("reset-password-confirm") });
  const url = await follow(email);
  expect(url).toMatch(/^meditime:\/\/reset-password-confirm\?code=[0-9a-f]{64}$/);
  const token = await mine.receivedToken(url);
  expect((await mine.auth.resetPassword({ newPassword, token: token! })).error).toBeNull();
  expect((await mine.auth.signIn.email({ email, password: newPassword })).error).toBeNull();
});
