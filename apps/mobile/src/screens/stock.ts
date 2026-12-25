import type { Form } from "@meditime/client";
import { useTranslation } from "react-i18next";
import { useFormat } from "../i18n";
import { mutations, useAction } from "../client";
import { toast } from "../ui/Toasts";

/** `J'ai racheté une boîte`: adds a full box, which can be undone. */
export function useRefill(calendarId: string) {
  const { t } = useTranslation();
  const format = useFormat();
  const change = useAction(mutations.changeStock(calendarId));
  return {
    busy: change.isPending,
    refill: ({ id, name, form, boxCapacity }: { id: string; name: string; form: Form; boxCapacity: number }) => {
      // Once bought, the line that called this may be gone, and with it `mutate`'s own callbacks.
      change.mutateAsync({ medicineId: id, reason: "refill", delta: boxCapacity }).then(() => toast(t("medicine_list.refilled", { name, quantity: format.quantity(boxCapacity, form) }), {
        label: t("cancel"),
        onPress: () => change.mutate({ medicineId: id, reason: "correction", delta: -boxCapacity }),
      }), () => undefined); // `useAction` already told the failure.
    },
  };
}
