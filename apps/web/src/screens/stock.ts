import { addDays, coveredUntil, type Day, today } from "@meditime/client";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { queries } from "@/lib/client";
import { useFormat } from "@/lib/format";

/** Medicines to buy again soon, with the last day their stock covers. */
export function useLowStock(calendar: { id: string; stockDecrement: "daily" | "pillbox" } | undefined) {
  const day = today();
  const id = calendar?.id ?? "";
  const medicines = useQuery({ ...queries.medicines(id), enabled: !!calendar });
  const byPillbox = calendar?.stockDecrement === "pillbox";
  const pillbox = useQuery({ ...queries.pillbox(id, day), enabled: byPillbox });
  if (!medicines.data || (byPillbox && !pillbox.data)) return [];
  // A prepared pillbox already took its whole week out of the stock; one still to prepare will.
  const from = !byPillbox ? day : pillbox.data!.fill ? addDays(pillbox.data!.weekStart, 7) : pillbox.data!.weekStart;
  return medicines.data
    .filter((m) => m.boxCapacity > 0 && m.stock <= m.stockAlertThreshold)
    .map((m) => ({ name: m.name, until: coveredUntil(m, from) }))
    // Nothing left to take: no reason to buy it again.
    .filter((m): m is { name: string; until: Day } => m.until !== null)
    .sort((a, b) => a.until.localeCompare(b.until));
}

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
