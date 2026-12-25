import { clearCacheOnAccountChange, errorCode } from "@meditime/client";
import { createExpoClient } from "@meditime/client/expo";
import { createWebClient } from "@meditime/client/web";
import i18next from "i18next";
import { useMutation, type UseMutationOptions } from "@tanstack/react-query";
import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import { openAuthSessionAsync } from "expo-web-browser";
import { useTranslation } from "react-i18next";
import { Platform } from "react-native";
import { toast } from "./ui/Toasts";

export const baseUrl = process.env.EXPO_PUBLIC_API_URL ?? "";
if (!baseUrl) throw new Error("EXPO_PUBLIC_API_URL is not set");

type Client = Omit<ReturnType<typeof createExpoClient>, "auth"> & { auth: ReturnType<typeof createWebClient>["auth"] };

// In a browser (development only) the session is a cookie the browser keeps by itself.
function browserClient(baseUrl: string): Client {
  const client = createWebClient({ baseUrl });
  const returnTo = async (page: string) => `${location.origin}/${page}?lang=${i18next.language}`;
  return {
    ...client,
    returnTo,
    openSession: async () => false,
    receivedToken: async (url) => new URL(url).searchParams.get("token"),
    signInWith: async (provider) => client.auth.signIn.social({ provider, callbackURL: await returnTo("calendars") }),
    linkWith: async (provider, page) => client.auth.linkSocial({ provider, callbackURL: await returnTo(page), errorCallbackURL: await returnTo(page) }),
  };
}

export const { auth, queries, mutations, queryClient, hooks, returnTo, openSession, receivedToken, signInWith, linkWith }: Client = Platform.OS === "web"
  ? browserClient(baseUrl)
  : createExpoClient({
      baseUrl,
      scheme: "meditime",
      storage: SecureStore,
      crypto: { randomUUID: Crypto.randomUUID, sha256: (text) => Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, text) },
      language: () => i18next.language,
      openBrowser: openAuthSessionAsync,
    });
export const onAccount = clearCacheOnAccountChange(queryClient);

/** Text of a failed request. A code without its own sentence gets the general one. */
export function useErrorText() {
  const { t } = useTranslation();
  return (error: unknown) => t([`errors.${errorCode(error)}`, "errors.internal_error"]);
}

/** `useMutation` for what a person asks for: a failure is always told. */
export function useAction<T, V, C>(options: UseMutationOptions<T, Error, V, C>) {
  const errorText = useErrorText();
  return useMutation({ ...options, onError: (error) => toast(errorText(error)) });
}
