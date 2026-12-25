import type { Form } from "@meditime/client";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { hooks, mutations, useAction } from "@/lib/client";
import { useFormat } from "@/lib/format";

export const { useCoverage, useStock, useLowStock, useWeekToFill } = hooks;

/** `J'ai racheté une boîte`: adds a full box, which can be undone. */
export function useRefill(calendarId: string) {
  const { t } = useTranslation();
  const format = useFormat();
  const change = useAction(mutations.changeStock(calendarId));
  return {
    busy: change.isPending,
    refill: ({ id, name, form, boxCapacity }: { id: string; name: string; form: Form; boxCapacity: number }) => {
      // The page that called this may be left at once, and with it `mutate`'s own callbacks.
      change.mutateAsync({ medicineId: id, reason: "refill", delta: boxCapacity }).then(() => toast.success(t("medicine_list.refilled", { name, quantity: format.quantity(boxCapacity, form) }), {
        action: { label: t("cancel"), onClick: () => change.mutate({ medicineId: id, reason: "correction", delta: -boxCapacity }) },
      }), () => undefined); // `useAction` already told the failure.
    },
  };
}
