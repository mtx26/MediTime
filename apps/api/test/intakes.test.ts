import { generateKeyPairSync, verify } from "node:crypto";
import { createServer, type IncomingHttpHeaders } from "node:http2";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { apns, type Intakes } from "../src/apns.js";
import { db, pool } from "../src/db/client.js";
import { showIntakes } from "../src/jobs/intakes.js";
import { app, signedIn } from "./helpers.js";

type User = Awaited<ReturnType<typeof signedIn>>;
const phoneToken = "a1".repeat(40);
let owner: User, daily: string, shown: { tokens: string[]; intakes: Intakes }[] = [], gone: string[] = [];
const call = (method: string, path: string, body?: unknown) =>
  app.request(path, { method, headers: { ...owner.headers, "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
const json = async (method: string, path: string, body?: unknown) => (await call(method, path, body)).json();
const register = (activityToken?: string, token = "ExponentPushToken[intakes-owner]") => call("PUT", "/api/me/devices", { token, provider: "expo", platform: "ios", activityToken });
/** Runs the job at this hour in Brussels, one hour ahead of UTC in winter. */
const pass = async (time: string, day = "2033-01-10") => {
  shown = [];
  await showIntakes(db, new Date(`${day}T${time}:00+01:00`), { timeZone: "UTC", language: "en", start: async (tokens, intakes) => { shown.push({ tokens, intakes }); return gone; } });
  return shown.filter(({ tokens }) => tokens.includes(phoneToken)).map(({ intakes }) => intakes);
};

beforeAll(async () => {
  owner = await signedIn("owner@intakes.test");
  const calendar = async (name: string, stockDecrement: string) => {
    const { id } = await json("POST", "/api/calendars", { name });
    await call("PATCH", `/api/calendars/${id}`, { stockDecrement });
    await call("POST", `/api/calendars/${id}/medicines`, { name: "Bisoprolol", schedules: [{ timeOfDay: "morning", tabletCount: 1 }, { timeOfDay: "evening", tabletCount: 0.5 }] });
    return id as string;
  };
  daily = await calendar("Papa", "daily");
  await calendar("Mamie", "pillbox");
  await call("POST", `/api/calendars/${daily}/medicines`, { name: "Atorvastatine", schedules: [{ timeOfDay: "evening", tabletCount: 1 }] });
  await call("PATCH", "/api/me/settings", { language: "fr", timeZone: "Europe/Brussels" });
  await register(phoneToken);
  // These tests happen in 2033, where the sign-in must still stand.
  await pool.query("update session set expires_at = '2034-01-01' where user_id = $1", [owner.id]);
});
beforeEach(async () => { gone = []; await pool.query("update push_devices set activity_shown_through = '2033-01-01', activity_token = $1 where token = 'ExponentPushToken[intakes-owner]'", [phoneToken]); });
afterAll(() => pool.end());

test("what to take is shown once, at the hour the person set, for calendars without a pillbox", async () => {
  expect(await pass("18:59")).toEqual([]);
  expect(await pass("19:00")).toEqual([{
    id: "evening", title: "Ce soir", calendar: "Papa", time: "19:00", count: "2", lines: [{ name: "Atorvastatine", quantity: "1" }, { name: "Bisoprolol", quantity: "½" }],
  }]);
  expect(await pass("19:01")).toEqual([]);
  // Nothing to take at noon.
  expect(await pass("12:00", "2033-01-11")).toEqual([]);
  expect((await pass("08:02", "2033-01-12")).map(({ title }) => title)).toEqual(["Ce matin"]);
});

test("a server that was stopped does not tell an hour that is long gone", async () => {
  expect(await pass("19:29")).toHaveLength(1);
  expect(await pass("19:45", "2033-01-11")).toEqual([]);
});

test("a phone that has just signed in is not told of the past", async () => {
  await pool.query("update push_devices set activity_shown_through = '2033-01-10T19:10:00+01:00' where token = 'ExponentPushToken[intakes-owner]'");
  expect(await pass("19:12")).toEqual([]);
});

test("hidden medicines are only counted, and switches are obeyed", async () => {
  await call("PATCH", "/api/me/settings", { hideNames: true });
  expect((await pass("19:00"))[0].lines).toEqual([{ name: "Médicaments", quantity: "2" }]);
  await call("PATCH", "/api/me/settings", { hideNames: false, pushEnabled: false });
  expect(await pass("19:00", "2033-01-11")).toEqual([]);
  await call("PATCH", "/api/me/settings", { pushEnabled: true });
});

test("a phone is told once whatever its tokens, and forgotten when Apple no longer knows it", async () => {
  await register(phoneToken, "ExponentPushToken[intakes-renewed]");
  await pool.query("update push_devices set activity_shown_through = '2033-01-01' where token = 'ExponentPushToken[intakes-renewed]'");
  gone = [phoneToken];
  expect(await pass("19:00")).toHaveLength(1);
  expect(await pass("19:00", "2033-01-11")).toEqual([]);
  // An application that does not send it leaves it as it is.
  await register(phoneToken);
  await register();
  expect((await pool.query("select activity_token from push_devices where token = 'ExponentPushToken[intakes-owner]'")).rows[0].activity_token).toBe(phoneToken);
});

test("Apple is spoken to as it asks", async () => {
  const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const received: { headers: IncomingHttpHeaders; body: any }[] = [];
  const server = createServer((req, res) => {
    let body = "";
    req.on("data", (chunk: Buffer) => { body += chunk.toString(); });
    req.on("end", () => {
      received.push({ headers: req.headers, body: JSON.parse(body) });
      const path = req.url;
      if (path.endsWith("dead")) { res.statusCode = 410; res.end('{"reason":"Unregistered"}'); }
      else if (path.endsWith("refused")) { res.statusCode = 403; res.end('{"reason":"InvalidProviderToken"}'); }
      else res.end();
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const start = apns({ host: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, keyId: "KEY", teamId: "TEAM", bundleId: "app.test", privateKey: String(privateKey.export({ type: "pkcs8", format: "pem" })) });
  const intakes: Intakes = { id: "evening", title: "Ce soir", calendar: "Papa", time: "19:00", count: "1", lines: [{ name: "Bisoprolol", quantity: "½" }] };
  try {
    expect(await start(["alive", "dead"], intakes)).toEqual(["dead"]);
    const [{ headers, body }] = received;
    expect(headers).toMatchObject({ "apns-push-type": "liveactivity", "apns-topic": "app.test.push-type.liveactivity", "apns-priority": "10" });
    expect(body.aps).toMatchObject({ event: "start", "attributes-type": "LiveActivityAttributes", attributes: {}, alert: { title: "Ce soir, Papa", body: "Bisoprolol ½" } });
    expect(body.aps["content-state"].name).toBe("IntakesNow");
    expect(JSON.parse(body.aps["content-state"].props)).toEqual(intakes);
    const [head, claims, signature] = headers.authorization!.replace("bearer ", "").split(".");
    expect(JSON.parse(Buffer.from(head, "base64url").toString())).toEqual({ alg: "ES256", kid: "KEY" });
    expect(verify("sha256", Buffer.from(`${head}.${claims}`), { key: publicKey, dsaEncoding: "ieee-p1363" }, Buffer.from(signature, "base64url"))).toBe(true);
    await expect(start(["refused"], intakes)).rejects.toThrow("APNs answered 403 InvalidProviderToken");
  } finally { server.close(); }
  await expect(start(["alive"], intakes)).rejects.toThrow();
});
