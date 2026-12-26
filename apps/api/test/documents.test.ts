import Anthropic from "@anthropic-ai/sdk";
import { afterAll, beforeAll, expect, test } from "vitest";
import type { PrescriptionClient } from "../src/ai/prescription.js";
import { createApp } from "../src/app.js";
import { createAuth } from "../src/auth.js";
import { db, pool } from "../src/db/client.js";
import { signedIn } from "./helpers.js";

type User = Awaited<ReturnType<typeof signedIn>>;
let user: User, other: User;

// The model is replaced by a scripted reply: these tests cover what the API does around it.
let reply: { stop_reason: string; parsed_output: unknown };
const requests: any[] = [];
const client = { parse: async (request: unknown) => (requests.push(request), reply) } as unknown as PrescriptionClient;
const withAi = createApp(db, createAuth(db), { client, model: "test-model", perHour: 3, perAccountPerDay: 100, perDay: 100 });
const withoutAi = createApp(db, createAuth(db));

const analyze = (app: typeof withAi, who: User | null, body: unknown) =>
  app.request("/api/documents/analyze", {
    method: "POST", headers: { ...who?.headers, "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
const png = { mediaType: "image/png", data: "iVBORw0KGgo=" };

beforeAll(async () => {
  [user, other] = await Promise.all(["user", "other"].map((n) => signedIn(`${n}@documents.test`)));
});
afterAll(() => pool.end());

test("an analysis returns a proposal cleaned to what the medicine routes accept", async () => {
  reply = {
    stop_reason: "end_turn",
    parsed_output: { medicines: [
      { name: " Paracetamol\n", doseMg: 500, schedules: [
        { timeOfDay: "morning", intervalDays: 1, tabletCount: 0.5, startDate: "2026-06-01", endDate: "2026-06-07" },
        { timeOfDay: "evening", intervalDays: 0, tabletCount: 1.004, startDate: "next Monday", endDate: "soon" },
        { timeOfDay: "noon", intervalDays: 1, tabletCount: 0, startDate: null, endDate: null },
      ] },
      { name: "Bisoprolol", doseMg: 2.5, schedules: [{ timeOfDay: "noon", intervalDays: 1, tabletCount: 1, startDate: "2026-06-05", endDate: "2026-06-01" }] },
      { name: "Vitamin D", doseMg: -1, schedules: [] },
      { name: "  ", doseMg: null, schedules: [] },
    ] },
  };
  const res = await analyze(withAi, user, png);
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ medicines: [
    { name: "Paracetamol", doseMg: 500, schedules: [
      { timeOfDay: "morning", intervalDays: 1, tabletCount: 0.5, startDate: "2026-06-01", endDate: "2026-06-07" },
      { timeOfDay: "evening", intervalDays: 1, tabletCount: 1, startDate: null, endDate: null },
    ] },
    { name: "Bisoprolol", doseMg: 2.5, schedules: [{ timeOfDay: "noon", intervalDays: 1, tabletCount: 1, startDate: null, endDate: null }] },
    { name: "Vitamin D", doseMg: null, schedules: [] },
  ] });
  expect(requests.at(-1)).toMatchObject({ model: "test-model", fallbacks: "default" });
  // A duration is counted from a day the model has to be told.
  expect(requests.at(-1).messages[0].content[1].text).toContain(new Date().toISOString().slice(0, 10));
  expect(requests.at(-1).messages[0].content[0]).toEqual({ type: "image", source: { type: "base64", media_type: "image/png", data: png.data } });
});

test("a PDF is sent as a document", async () => {
  await analyze(withAi, user, { mediaType: "application/pdf", data: "JVBERi0=" });
  expect(requests.at(-1).messages[0].content[0]).toMatchObject({ type: "document", source: { media_type: "application/pdf" } });
});

test("a reply that cannot be trusted is an error, never a partial proposal", async () => {
  for (const stop_reason of ["refusal", "max_tokens", "schema_enforcement_failed"]) {
    reply = { stop_reason, parsed_output: { medicines: [{ name: "Half read", doseMg: null, schedules: [] }] } };
    const res = await analyze(withAi, other, png);
    expect(res.status, stop_reason).toBe(422);
    expect(await res.json()).toEqual({ error: "analysis_failed" });
  }
});

test("an unreadable reply never carries the document's text into an error", async () => {
  const leaking = { parse: async () => { throw new Error("Unexpected token in: Patient Jean Exemple, Paracetamol"); } } as unknown as PrescriptionClient;
  const app = createApp(db, createAuth(db), { client: leaking, model: "test-model", perHour: 3, perAccountPerDay: 100, perDay: 100 });
  const res = await analyze(app, user, png);
  expect(res.status).toBe(422);
  expect(await res.text()).not.toContain("Jean Exemple");
});

test("oversized bodies are refused before being parsed", async () => {
  const sent = requests.length;
  expect((await analyze(withAi, user, { mediaType: "image/png", data: "A".repeat(7_300_000) })).status).toBe(413);
  const big = await withAi.request("/api/calendars", {
    method: "POST", headers: { ...user.headers, "Content-Type": "application/json" }, body: JSON.stringify({ name: "x".repeat(200_000) }),
  });
  expect(big.status).toBe(413);
  expect(requests.length).toBe(sent);
});

test("analyses are limited per account, for signed-in users, on valid documents", async () => {
  reply = { stop_reason: "end_turn", parsed_output: { medicines: [] } };
  // `user` has used 2 of 3, `other` 3 of 3.
  expect((await analyze(withAi, other, png)).status).toBe(429);
  expect((await analyze(withAi, user, png)).status).toBe(200);
  expect((await analyze(withAi, user, png)).status).toBe(429);

  const sent = requests.length;
  expect((await analyze(withAi, null, png)).status).toBe(401);
  for (const bad of [{ mediaType: "image/heic", data: "AAAA" }, { mediaType: "image/png", data: "not base64!" }, { mediaType: "image/png" }]) {
    expect((await analyze(withAi, user, bad)).status).toBe(400);
  }
  expect(requests.length).toBe(sent);
  expect((await analyze(withoutAi, user, png)).status).toBe(503);
});

test("all the accounts together have a ceiling, whatever each may still run", async () => {
  reply = { stop_reason: "end_turn", parsed_output: { medicines: [] } };
  const app = createApp(db, createAuth(db), { client, model: "test-model", perHour: 10, perAccountPerDay: 10, perDay: 2 });
  expect([(await analyze(app, user, png)).status, (await analyze(app, other, png)).status]).toEqual([200, 200]);
  const refused = await analyze(app, other, png);
  expect(refused.status).toBe(429);
  expect(await refused.json()).toEqual({ error: "analyses_paused" });
});

test("one account cannot use up the ceiling of all, and what is not billed does not count", async () => {
  reply = { stop_reason: "end_turn", parsed_output: { medicines: [] } };
  const app = createApp(db, createAuth(db), { client, model: "test-model", perHour: 10, perAccountPerDay: 1, perDay: 2 });
  expect((await analyze(app, user, png)).status).toBe(200);
  expect((await analyze(app, user, png)).status).toBe(429);
  expect((await analyze(app, other, png)).status).toBe(200);

  const refusing = { parse: () => Promise.reject(new Anthropic.BadRequestError(400, undefined, "unreadable", new Headers())) } as unknown as typeof client;
  const unread = createApp(db, createAuth(db), { client: refusing, model: "test-model", perHour: 10, perAccountPerDay: 10, perDay: 1 });
  expect([(await analyze(unread, user, png)).status, (await analyze(unread, other, png)).status]).toEqual([422, 422]);
});
