import { QueryClient } from "@tanstack/react-query";
import { type ApiOptions, createApi, errorStatus } from "./api";
import { createMutations } from "./mutations";
import { createQueries } from "./queries";

export { errorCode, errorStatus } from "./api";
export * from "./days";
export * from "./gs1";
export * from "./intakes";
export * from "./prescription";
export { keys } from "./queries";

/** Everything an application needs to talk to MediTime, created once at start-up. */
export function createClient(options: ApiOptions) {
  const api = createApi(options);
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        // Moving between screens reuses the cache; coming back to the application always
        // refetches, which is how changes made by other members appear.
        staleTime: 30_000,
        refetchOnWindowFocus: "always",
        refetchOnReconnect: "always",
        // A refusal (4xx) will not change by asking again.
        retry: (failures, error) => (errorStatus(error) ?? 500) >= 500 && failures < 2,
      },
    },
  });
  return { queryClient, queries: createQueries(api), mutations: createMutations(api) };
}

/**
 * Empties the cache whenever the signed-in account changes, sign-out and expired session
 * included: health data of one person must never be shown to the next.
 * `userId` is undefined while the session is loading.
 */
export function clearCacheOnAccountChange(queryClient: QueryClient) {
  let current: string | null | undefined;
  return (userId: string | null | undefined) => {
    if (userId === undefined || userId === current) return;
    if (current !== undefined) queryClient.clear();
    current = userId;
  };
}
