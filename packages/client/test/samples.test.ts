import { type QueryClient, QueryObserver } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { createClient, pillboxSteps, today } from "../src/index";
import { sampleClient } from "../src/samples";

describe("sample data of the skeletons", () => {
  const fetch = vi.fn<() => Promise<Response>>();
  const { queries, mutations } = createClient({ baseUrl: "http://localhost:3000", fetch });
  const id = "any", day = today();
  const read = (options: object) => new QueryObserver(sampleClient, options as ConstructorParameters<typeof QueryObserver>[1]);

  // A page waits for these: without a sample its skeleton is empty.
  it.each(Object.entries({
    calendars: queries.calendars(), calendar: queries.calendar(id), medicines: queries.medicines(id), schedule: queries.schedule(id, day),
    pillboxHistory: queries.pillboxHistory(id), missedIntakes: queries.missedIntakes(id, day, day), members: queries.members(id), links: queries.links(id),
    agenda: queries.agenda(id), invitations: queries.invitations(), notifications: queries.notifications(), settings: queries.settings(),
    devices: queries.devices(), signInProviders: queries.signInProviders(), accounts: { queryKey: ["accounts"] },
  }))("answers %s at once, without the API", (_, options) => {
    const observer = read(options);
    const stop = observer.subscribe(() => {});
    expect(observer.getCurrentResult().data).toBeDefined();
    stop();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("has something to put in the pillbox", () => {
    const { data } = read(queries.schedule(id, day)).getCurrentResult() as { data: { intakes: Parameters<typeof pillboxSteps>[0] } };
    expect(pillboxSteps(data.intakes).length).toBeGreaterThan(0);
  });

  it("lets no change reach the API", () => {
    const client: QueryClient = sampleClient;
    void client.getMutationCache().build(client, client.defaultMutationOptions(mutations.deleteCalendar(id))).execute(undefined);
    expect(fetch).not.toHaveBeenCalled();
  });
});
