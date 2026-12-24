import { expoClient } from "@better-auth/expo/client";
import { focusManager } from "@tanstack/react-query";
import { magicLinkClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";
import { AppState } from "react-native";
import { createClient } from "./index";

type ExpoOptions = {
  baseUrl: string;
  /** Deep link scheme of the application; the API must list it (`meditime://`) in `TRUSTED_ORIGINS`. */
  scheme: string;
  /** The `expo-secure-store` module: native modules are installed by the application. */
  storage: Parameters<typeof expoClient>[0]["storage"];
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
  return { ...createClient({ baseUrl, getCookie: () => auth.getCookie() }), auth };
}
