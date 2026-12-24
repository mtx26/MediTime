import { clearCacheOnAccountChange, errorCode } from "@meditime/client";
import { createWebClient } from "@meditime/client/web";
import { useMutation, type UseMutationOptions } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

export const { auth, queries, mutations, queryClient, hooks } = createWebClient({ baseUrl: import.meta.env.VITE_API_URL || location.origin });
export const onAccount = clearCacheOnAccountChange(queryClient);

/** Text of a failed request. A code without its own sentence gets the general one. */
export function useErrorText() {
  const { t } = useTranslation();
  return (error: unknown) => t([`errors.${errorCode(error)}`, "errors.internal_error"]);
}

/** `useMutation` for what a person asks for: a failure is always told. */
export function useAction<T, V, C>(options: UseMutationOptions<T, Error, V, C>) {
  const errorText = useErrorText();
  return useMutation({ ...options, onError: (error) => void toast.error(errorText(error)) });
}
