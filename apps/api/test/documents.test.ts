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
const withAi = createApp(db, createAuth(db), { client, model: "test-model", perHour: 3 });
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
        { timeOfDay: "morning", intervalDays: 1, tabletCount: 0.5, startDate: "2026-06-01" },
        { timeOfDay: "evening", intervalDays: 0, tabletCount: 1.004, startDate: "next Monday" },
        { timeOfDay: "noon", intervalDays: 1, tabletCount: 0, startDate: null },
      ] },
      { name: "Bisoprolol", doseMg: 2.5, schedules: [] },
      { name: "Vitamin D", doseMg: -1, schedules: [] },
      { name: "  ", doseMg: null, schedules: [] },
    ] },
  };
  const res = await analyze(withAi, user, png);
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ medicines: [
    { name: "Paracetamol", doseMg: 500, schedules: [
      { timeOfDay: "morning", intervalDays: 1, tabletCount: 0.5, startDate: "2026-06-01" },
      { timeOfDay: "evening", intervalDays: 1, tabletCount: 1, startDate: null },
    ] },
    { name: "Bisoprolol", doseMg: 2.5, schedules: [] },
    { name: "Vitamin D", doseMg: null, schedules: [] },
  ] });
  expect(requests.at(-1)).toMatchObject({ model: "test-model", fallbacks: "default" });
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
