import { magicLinkClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";
import { createClient } from "./index";

export function createWebClient({ baseUrl }: { baseUrl: string }) {
  return {
    ...createClient({ baseUrl }),
    auth: createAuthClient({ baseURL: baseUrl, plugins: [magicLinkClient()] }),
  };
}
