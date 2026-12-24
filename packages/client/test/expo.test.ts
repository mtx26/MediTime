import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { app, lastLinkFor, post } from "../../../apps/api/test/helpers";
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
  return createExpoClient({ baseUrl: "http://localhost:3000", scheme: "meditime", storage });
}

/** Address the e-mailed link sends the phone to. */
async function linkFor(email: string) {
  await post("/api/auth/sign-in/magic-link", { email, callbackURL: "meditime://login" }, { "expo-origin": "meditime://" });
  return (await app.request(lastLinkFor(email))).headers.get("location")!;
}

it("opens the account the phone asked a link for", async () => {
  const { openSession, queryClient, queries } = phone();
  expect(await openSession(await linkFor("phone@client.test"), "Phone@client.test ")).toBe(true);
  expect(await queryClient.fetchQuery(queries.calendars())).toEqual([]);
});

it("refuses the session of someone else, and addresses without one", async () => {
  const { openSession, queryClient, queries } = phone();
  expect(await openSession(await linkFor("attacker@client.test"), "victim@client.test")).toBe(false);
  expect(await openSession("meditime://login?error=INVALID_TOKEN", "victim@client.test")).toBe(false);
  expect(await openSession("meditime://login?cookie=better-auth.session_token%3Dforged", "victim@client.test")).toBe(false);
  await expect(queryClient.fetchQuery(queries.calendars())).rejects.toMatchObject({ statusCode: 401 });
});
