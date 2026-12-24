import { mutations, useAction } from "@/lib/client";

/** Accepting or declining one invitation. */
export function useAnswer(id: string) {
  const accept = useAction(mutations.acceptInvitation());
  const decline = useAction(mutations.declineInvitation());
  return {
    busy: accept.isPending || decline.isPending,
    accept: (onSuccess?: () => void) => accept.mutate(id, { onSuccess }),
    decline: (onSuccess?: () => void) => decline.mutate(id, { onSuccess }),
  };
}
