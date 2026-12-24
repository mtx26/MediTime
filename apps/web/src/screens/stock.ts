import { addDays, coveredUntil, type Schedule, today } from "@meditime/client";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { mutations, queries, useAction } from "@/lib/client";
import { useFormat } from "@/lib/format";

type Calendar = { id: string; stockDecrement: "daily" | "pillbox" };
type Stocked = { stock: number; boxCapacity: number; stockAlertThreshold: number; schedules: Schedule[] };

/** Gives the last day a medicine's stock covers. Null while unknown. */
export function useCoverage(calendar: Calendar | undefined) {
  const day = today();
  const byPillbox = calendar?.stockDecrement === "pillbox";
  const pillbox = useQuery({ ...queries.pillbox(calendar?.id ?? "", day), enabled: byPillbox });
  if (!calendar || (byPillbox && !pillbox.data)) return null;
  // A prepared pillbox already took its whole week out of the stock; one still to prepare will.
  const from = !byPillbox ? day : pillbox.data!.fill ? addDays(pillbox.data!.weekStart, 7) : pillbox.data!.weekStart;
  /** Null when the stock is not tracked, or outlasts the treatment. */
  return (medicine: Stocked) => (medicine.boxCapacity > 0 ? coveredUntil(medicine, from) : null);
}

/** Tracked medicines that will run out, the soonest first. `low`: time to buy it again. */
export function useStock(calendar: Calendar | undefined) {
  const medicines = useQuery({ ...queries.medicines(calendar?.id ?? ""), enabled: !!calendar });
  const coverage = useCoverage(calendar);
  if (!medicines.data || !coverage) return null;
  return medicines.data
    // Nothing left to take: no reason to buy it again.
    .flatMap((medicine) => { const until = coverage(medicine); return until ? [{ ...medicine, until, low: medicine.stock <= medicine.stockAlertThreshold }] : []; })
    .sort((a, b) => a.until.localeCompare(b.until));
}

export const useLowStock = (calendar: Calendar | undefined) => (useStock(calendar) ?? []).filter((medicine) => medicine.low);

/** One line for all of them: the medicine and its date, or how many there are. */
export function useLowStockText() {
  const { t } = useTranslation();
  const format = useFormat();
  return (low: ReturnType<typeof useLowStock>) => {
    if (low.length > 1) return t("stock_alert_line.several", { count: low.length });
    const [{ name, until }] = low;
    return until < today() ? t("stock_alert_line.empty", { name }) : t("stock_alert_line.until", { name, date: format.day(until) });
  };
}

/** `J'ai racheté une boîte`: adds a full box, which can be undone. */
export function useRefill(calendarId: string) {
  const { t } = useTranslation();
  const change = useAction(mutations.changeStock(calendarId));
  return {
    busy: change.isPending,
    refill: ({ id, name, boxCapacity }: { id: string; name: string; boxCapacity: number }) => change.mutate({ medicineId: id, reason: "refill", delta: boxCapacity }, {
      onSuccess: () => void toast.success(t("medicine_list.refilled", { count: boxCapacity, name }), {
        action: { label: t("cancel"), onClick: () => change.mutate({ medicineId: id, reason: "correction", delta: -boxCapacity }) },
      }),
    }),
  };
}
