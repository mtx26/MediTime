import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { auth } from "./client";
import { forgetDevice } from "./push";
import { toast } from "./ui/Toasts";

/** The ways this person may sign in: a password (`credential`) and the providers linked. */
export function useAccounts() {
  const query = useQuery({
    queryKey: ["accounts"],
    queryFn: async () => {
      const { data, error } = await auth.listAccounts();
      if (error) throw new Error(error.message);
      return data.map(({ id, providerId }) => ({ id, provider: providerId }));
    },
  });
  return { ...query, linked: (provider: string) => query.data?.find((account) => account.provider === provider) };
}

type Failed = { status: number } | null | undefined;
/** Runs a request to the auth API, which answers errors instead of throwing them. Status 0: no network. */
export const failureOf = (request: Promise<{ error: Failed }>) => request.then(({ error }) => error ?? null, () => ({ status: 0 }));

export function useTellFailure() {
  const { t } = useTranslation();
  return ({ status }: { status: number }) => toast(t(status === 0 ? "errors.network_error" : status === 429 ? "errors.too_many_requests" : "errors.internal_error"));
}

export function useSignOut() {
  const tell = useTellFailure();
  return async () => {
    // Without a network the sign-out fails too, and the phone stays registered with its account.
    await forgetDevice().catch(() => undefined);
    const failed = await failureOf(auth.signOut());
    if (failed) tell(failed);
  };
}
