import type { App } from "@meditime/api";
import { DetailedError, hc } from "hono/client";

export type ApiOptions = {
  /** Public address of the API, without a trailing slash. */
  baseUrl: string;
  /** Session cookie, on platforms that have no cookie jar of their own (mobile). */
  getCookie?: () => Promise<string>;
  fetch?: typeof fetch;
};

export const createApi = ({ baseUrl, getCookie, fetch }: ApiOptions) =>
  hc<App>(baseUrl, {
    fetch,
    // A cookie set by hand and one added by the platform would conflict.
    init: { credentials: getCookie ? "omit" : "include" },
    headers: async (): Promise<Record<string, string>> => (getCookie ? { Cookie: await getCookie() } : {}),
  }).api;

export type Api = ReturnType<typeof createApi>;

/** HTTP status of a failed request; null when the server could not be reached. */
export const errorStatus = (error: unknown): number | null =>
  (error instanceof DetailedError && typeof error.statusCode === "number") ? error.statusCode : null;

/** Stable code to translate: the API's own (`already_member`…), `invalid_request`, or `network_error`. */
export function errorCode(error: unknown): string {
  const status = errorStatus(error);
  if (status === null) return "network_error";
  const { data } = (error as DetailedError).detail as { data?: { error?: unknown } };
  if (typeof data?.error === "string") return data.error;
  // Validation failures carry the details of the check, not a code.
  return status === 400 ? "invalid_request" : "internal_error";
}
