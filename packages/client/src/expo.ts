import { expoClient, getSetCookie, storageAdapter } from "@better-auth/expo/client";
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
  // Native modules are installed by the application.
  /** `expo-secure-store` */
  storage: Storage;
  /** `expo-crypto` */
  crypto: { randomUUID: () => string; sha256: (text: string) => Promise<string> };
  /** `openAuthSessionAsync` of `expo-web-browser` */
  openBrowser: (url: string, returnUrl: string) => Promise<{ type: string; url?: string }>;
};

export function createExpoClient({ baseUrl, scheme, storage, crypto, openBrowser }: ExpoOptions) {
  const auth = createAuthClient({
    baseURL: baseUrl,
    plugins: [expoClient({ scheme, storagePrefix: scheme, storage }), magicLinkClient()],
  });
  // React Native has no window focus event: coming back to the foreground plays that part.
  focusManager.setEventListener((setFocused) => {
    const subscription = AppState.addEventListener("change", (state) => setFocused(state === "active"));
    return () => subscription.remove();
  });
  const kept = storageAdapter(storage);
  const verifierKey = `${scheme}_verifier`;

  /**
   * Address of the application to give the API. Other applications of the phone could receive
   * it: what comes back is a code that only the secret kept here can use.
   */
  const returnTo = async (page: string) => {
    // The same until it has served: every link asked for in the meantime works.
    let verifier = await kept.getItemAsync(verifierKey);
    if (!verifier) await kept.setItemAsync(verifierKey, verifier = crypto.randomUUID() + crypto.randomUUID());
    return `${scheme}://${page}?challenge=${await crypto.sha256(verifier)}`;
  };

  /** Uses the code of an address received from the API. Null when it is not one for this phone. */
  const receive = async (url: string) => {
    const code = new URL(url).searchParams.get("code");
    const verifier = await kept.getItemAsync(verifierKey);
    if (!code || !verifier) return null;
    const { data, error } = await auth.$fetch<{ cookie?: string; token?: string }>("/app-return", { method: "POST", body: { code, verifier } });
    if (error && error.status !== 400) throw new Error("The code could not be checked");
    if (!data) return null;
    await kept.setItemAsync(verifierKey, "");
    return data;
  };

  /** Ends a sign-in started by e-mail or with a provider. */
  const openSession = async (url: string): Promise<boolean> => {
    const cookie = (await receive(url))?.cookie;
    if (!cookie) return false;
    await kept.setItemAsync(`${scheme}_cookie`, getSetCookie(cookie));
    auth.$store.notify("$sessionSignal");
    return true;
  };

  return {
    ...createClient({ baseUrl, getCookie: () => auth.getCookie() }),
    auth,
    returnTo,
    openSession,
    /** Token of a password reset link. */
    resetToken: async (url: string) => (await receive(url))?.token ?? null,
    /** Signs in with a provider, in the system's browser window. Nothing happens if it is closed. */
    signInWith: async (provider: string) => {
      const callbackURL = await returnTo("login");
      // Not opened by the library, which expects the session itself in the address.
      const { data, error } = await auth.signIn.social({ provider, callbackURL, errorCallbackURL: callbackURL, disableRedirect: true });
      if (error || !data.url) return { error: error ?? { status: 500 } };
      // The state of the request becomes a cookie of that browser window.
      const result = await openBrowser(`${baseUrl}/api/auth/expo-authorization-proxy?${new URLSearchParams({ authorizationURL: data.url }).toString()}`, `${scheme}://login`);
      if (result.type !== "success" || !result.url) return { error: null };
      return { error: (await openSession(result.url)) ? null : { status: 500 } };
    },
  };
}
