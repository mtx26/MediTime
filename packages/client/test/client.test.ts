import { MutationObserver, QueryObserver } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { app, signedIn } from "../../../apps/api/test/helpers";
import { clearCacheOnAccountChange, createClient, errorCode, errorStatus } from "../src/index";

const baseUrl = "http://localhost:3000";
const week = "2026-12-24";

async function clientFor(email: string) {
  const { headers } = await signedIn(email);
  const requests: string[] = [];
  const client = createClient({
    baseUrl,
    getCookie: async () => headers.cookie,
    fetch: async (input, init) => {
      const request = new Request(input, init);
      requests.push(`${request.method} ${new URL(request.url).pathname}`);
      return app.request(request);
    },
  });
  return { ...client, requests };
}

describe("shared client", () => {
  it("shows a stock change everywhere it is computed from", async () => {
    const { queryClient, queries, mutations } = await clientFor("client-stock@example.com");
    const { id } = await new MutationObserver(queryClient, mutations.createCalendar()).mutate({ name: "Home" });
    // Mounted queries, as on a screen.
    const medicines = new QueryObserver(queryClient, queries.medicines(id));
    const pillbox = new QueryObserver(queryClient, queries.pillbox(id, week));
    const stop = [medicines.subscribe(() => {}), pillbox.subscribe(() => {})];

    const medicine = await new MutationObserver(queryClient, mutations.createMedicine(id)).mutate({
      name: "Paracetamol", boxCapacity: 30, stock: 20, schedules: [{ timeOfDay: "morning", tabletCount: 1 }],
    });
    // The mutation resolves once the refetch is done: no waiting here.
    expect(medicines.getCurrentResult().data).toMatchObject([{ id: medicine.id, stock: 20 }]);
    expect(pillbox.getCurrentResult().data?.medicines).toMatchObject([{ stock: 20, tablets: 7 }]);

    await new MutationObserver(queryClient, mutations.changeStock(id)).mutate({ medicineId: medicine.id, reason: "refill", delta: 10 });
    expect(medicines.getCurrentResult().data?.[0].stock).toBe(30);
    expect(pillbox.getCurrentResult().data?.medicines[0].stock).toBe(30);
    stop.forEach((unsubscribe) => unsubscribe());
  });

  it("forgets a deleted calendar without asking for it again", async () => {
    const { queryClient, queries, mutations, requests } = await clientFor("client-delete@example.com");
    const { id } = await new MutationObserver(queryClient, mutations.createCalendar()).mutate({ name: "Old" });
    await queryClient.fetchQuery(queries.calendar(id));
    await queryClient.fetchQuery(queries.calendars());
    const list = new QueryObserver(queryClient, queries.calendars());
    const stop = list.subscribe(() => {});
    requests.length = 0;

    await new MutationObserver(queryClient, mutations.deleteCalendar(id)).mutate();
    expect(list.getCurrentResult().data).toEqual([]);
    // Forgotten just after the caller is told, so that it can leave the screen first.
    await vi.waitFor(() => expect(queryClient.getQueryData(queries.calendar(id).queryKey)).toBeUndefined());
    expect(requests).toEqual([`DELETE /api/calendars/${id}`, "GET /api/calendars"]);
    stop();
  });

  it("gives the API's own code for a refusal and does not retry it", async () => {
    const { queryClient, queries, mutations, requests } = await clientFor("client-errors@example.com");
    requests.length = 0;
    const missing = await queryClient.fetchQuery(queries.calendar(crypto.randomUUID())).catch((e: unknown) => e);
    expect([errorStatus(missing), errorCode(missing)]).toEqual([404, "not_found"]);
    const invalid = await new MutationObserver(queryClient, mutations.createCalendar()).mutate({ name: "" }).catch((e: unknown) => e);
    expect([errorStatus(invalid), errorCode(invalid)]).toEqual([400, "invalid_request"]);
    expect(requests).toHaveLength(2);
    expect(errorCode(new TypeError("fetch failed"))).toBe("network_error");
  });

  it("empties the cache when the account changes, not when the session loads", () => {
    const { queryClient } = createClient({ baseUrl });
    const onAccount = clearCacheOnAccountChange(queryClient);
    const cached = () => queryClient.getQueryData(["calendars"]);
    onAccount(undefined);
    onAccount("a");
    queryClient.setQueryData(["calendars"], ["private"]);
    onAccount(undefined);
    onAccount("a");
    expect(cached()).toEqual(["private"]);
    onAccount(null);
    expect(cached()).toBeUndefined();
  });
});
