import { expoClient, getCookie, getSetCookie, storageAdapter } from "@better-auth/expo/client";
import { focusManager } from "@tanstack/react-query";
import { magicLinkClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";
import { AppState } from "react-native";
import { createClient } from "./index";

type Storage = Parameters<typeof expoClient>[0]["storage"];
type ExpoOptions = {
  baseUrl: string;
  /** Deep link scheme of the application; the API must list it (`meditime://`) in `TRUSTED_ORIGINS`. */
  scheme: string;
  /** The `expo-secure-store` module: native modules are installed by the application. */
  storage: Storage;
};

export function createExpoClient({ baseUrl, scheme, storage }: ExpoOptions) {
  const auth = createAuthClient({
    baseURL: baseUrl,
    plugins: [expoClient({ scheme, storagePrefix: scheme, storage }), magicLinkClient()],
  });
  // React Native has no window focus event: coming back to the foreground plays that part.
  focusManager.setEventListener((setFocused) => {
    const subscription = AppState.addEventListener("change", (state) => setFocused(state === "active"));
    return () => subscription.remove();
  });
  return {
    ...createClient({ baseUrl, getCookie: () => auth.getCookie() }),
    auth,
    /**
     * Ends a sign-in started by e-mail: the link comes back to the application with the session
     * in its address, which the library only reads for its own browser window.
     * Anyone can make such an address: a session of another account than `email`, the one this
     * phone asked a link for, is refused, or its owner would read what is typed next.
     */
    openSession: async (url: string, email: string): Promise<boolean> => {
      const received = new URL(url).searchParams.get("cookie");
      if (!received) return false;
      const cookies = getSetCookie(received);
      const session = await fetch(`${baseUrl}/api/auth/get-session`, { credentials: "omit", headers: { Cookie: getCookie(cookies) } })
        .then((res) => res.json() as Promise<{ user?: { email?: string } } | null>);
      if (session?.user?.email?.toLowerCase() !== email.trim().toLowerCase()) return false;
      await storageAdapter(storage).setItemAsync(`${scheme}_cookie`, cookies);
      auth.$store.notify("$sessionSignal");
      return true;
    },
  };
}
