import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { hooks, mutations, useAction } from "@/lib/client";

export const { useCoverage, useStock, useLowStock, useWeekToFill } = hooks;

/** `J'ai racheté une boîte`: adds a full box, which can be undone. */
export function useRefill(calendarId: string) {
  const { t } = useTranslation();
  const change = useAction(mutations.changeStock(calendarId));
  return {
    busy: change.isPending,
    refill: ({ id, name, boxCapacity }: { id: string; name: string; boxCapacity: number }) => {
      // The page that called this may be left at once, and with it `mutate`'s own callbacks.
      change.mutateAsync({ medicineId: id, reason: "refill", delta: boxCapacity }).then(() => toast.success(t("medicine_list.refilled", { count: boxCapacity, name }), {
        action: { label: t("cancel"), onClick: () => change.mutate({ medicineId: id, reason: "correction", delta: -boxCapacity }) },
      }), () => undefined); // `useAction` already told the failure.
    },
  };
}
