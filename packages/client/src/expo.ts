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
  /** Language of the application, for the e-mails it asks for. */
  language: () => string;
  /** `openAuthSessionAsync` of `expo-web-browser` */
  openBrowser: (url: string, returnUrl: string) => Promise<{ type: string; url?: string }>;
};

export function createExpoClient({ baseUrl, scheme, storage, crypto, language, openBrowser }: ExpoOptions) {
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
    return `${scheme}://${page}?challenge=${await crypto.sha256(verifier)}&lang=${language()}`;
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

  /** Asks a provider who the person is, in the system's browser window. `url` is null when it was closed. */
  const askProvider = async (page: string, start: (callbackURL: string) => Promise<{ data: { url?: string } | null; error: { status: number } | null }>) => {
    const { data, error } = await start(await returnTo(page));
    if (error || !data?.url) return { error: error ?? { status: 500 }, url: null };
    // The state of the request becomes a cookie of that browser window.
    const result = await openBrowser(`${baseUrl}/api/auth/expo-authorization-proxy?${new URLSearchParams({ authorizationURL: data.url }).toString()}`, `${scheme}://${page}`);
    return { error: null, url: (result.type === "success" && result.url) || null };
  };

  return {
    ...createClient({ baseUrl, getCookie: () => auth.getCookie() }),
    auth,
    returnTo,
    openSession,
    /** Token of a link that confirms something: a password reset, the deletion of the account. */
    receivedToken: async (url: string) => (await receive(url))?.token ?? null,
    // `disableRedirect`: not opened by the library, which expects the session itself in the address.
    /** Signs in with a provider. Nothing happens if the person gives up. */
    signInWith: async (provider: string) => {
      const { error, url } = await askProvider("login", (callbackURL) => auth.signIn.social({ provider, callbackURL, errorCallbackURL: callbackURL, disableRedirect: true }));
      return { error: !url || (await openSession(url)) ? error : { status: 500 } };
    },
    /** Adds a provider to the account signed in. `refused` is why the provider's answer was not accepted. */
    linkWith: async (provider: string, page: string): Promise<{ error: { status: number } | null; refused?: string | null }> => {
      const { error, url } = await askProvider(page, (callbackURL) => auth.linkSocial({ provider, callbackURL, errorCallbackURL: callbackURL, disableRedirect: true }));
      return { error, refused: url && new URL(url).searchParams.get("error") };
    },
  };
}
