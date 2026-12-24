import { clearCacheOnAccountChange, errorCode } from "@meditime/client";
import { createExpoClient } from "@meditime/client/expo";
import { createWebClient } from "@meditime/client/web";
import { useMutation, type UseMutationOptions } from "@tanstack/react-query";
import * as SecureStore from "expo-secure-store";
import { useTranslation } from "react-i18next";
import { Platform } from "react-native";
import { toast } from "./ui/Toasts";

const baseUrl = process.env.EXPO_PUBLIC_API_URL;
if (!baseUrl) throw new Error("EXPO_PUBLIC_API_URL is not set");

// In a browser (development only) the session is a cookie the browser keeps by itself.
const client = Platform.OS === "web"
  ? { ...createWebClient({ baseUrl }), openSession: async () => false }
  : createExpoClient({ baseUrl, scheme: "meditime", storage: SecureStore });

export const { auth, queries, mutations, queryClient, hooks } = client;
export const openSession: (url: string, email: string) => Promise<boolean> = client.openSession;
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
