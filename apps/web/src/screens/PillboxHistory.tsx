import { addDays, today, weekDays } from "@meditime/client";
import { useQuery } from "@tanstack/react-query";
import { Check, Pill, Undo2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { mutations, queries, useAction } from "@/lib/client";
import { useFormat } from "@/lib/format";
import { Line } from "@/shell/Line";
import { PageHeader } from "@/shell/PageHeader";
import { Failure, Skeleton } from "@/shell/states";

export default function PillboxHistory() {
  const { calendarId = "", lng } = useParams();
  const { t } = useTranslation();
  const format = useFormat();
  const calendar = useQuery(queries.calendar(calendarId));
  const history = useQuery(queries.pillboxHistory(calendarId));
  const restore = useAction(mutations.restorePillbox(calendarId));
  const failed = [calendar, history].find((query) => query.isError && !query.data);
  if (failed) return <Failure error={failed.error} onRetry={() => { void calendar.refetch(); void history.refetch(); }} />;
  if (!calendar.data || !history.data) return <Skeleton><PillboxHistory /></Skeleton>;

  const canEdit = calendar.data.role !== "viewer";
  const monday = weekDays(today())[0];
  // This week and the next one are the only ones still worth preparing.
  const toFill = calendar.data.stockDecrement === "pillbox" ? [addDays(monday, 7), monday].filter((week) => !history.data.some((fill) => fill.weekStart === week)) : [];
  const undo = (id: string) => restore.mutate(id, { onSuccess: () => void toast.success(t("pillbox_history.undone")) });
  return (
    <>
      <PageHeader title={t("pillbox_history.title")} back={{ to: `/${lng}/calendar/${calendarId}`, label: calendar.data.name }} />
      <ul className="divide-y rounded-xl border bg-card px-5 shadow-xs">
        {toFill.map((week) => (
          <Line key={week} wrap icon={Pill} title={format.weekRange(week, addDays(week, 6))} text={t("pillbox_history.not_filled")}>
            {canEdit && <Button asChild><Link to={`/${lng}/calendar/${calendarId}/pillbox?week=${week}`}><Pill />{t("pillbox.fill")}</Link></Button>}
          </Line>
        ))}
        {history.data.map((fill) => (
          <Line
            key={fill.id}
            wrap
            icon={Check}
            tone="good"
            title={format.weekRange(fill.weekStart, addDays(fill.weekStart, 6))}
            text={[
              fill.preparedByName ? t("pillbox_history.filled_by", { date: format.day(today(new Date(fill.preparedAt))), name: fill.preparedByName }) : t("pillbox_history.filled", { date: format.day(today(new Date(fill.preparedAt))) }),
              // The other forms have their own units: only tablets are totalled.
              ...(fill.tablets > 0 ? [format.quantity(fill.tablets, "tablet")] : []),
            ].join(", ")}
          >
            {fill.weekStart < monday
              ? <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold text-muted-foreground">{t("pillbox_history.over")}</span>
              : canEdit && <Button variant="outline" disabled={restore.isPending} onClick={() => undo(fill.id)}><Undo2 />{t("cancel")}</Button>}
          </Line>
        ))}
      </ul>
      <p className="-mt-2 px-1 text-sm text-muted-foreground">{t("pillbox_history.hint")}</p>
    </>
  );
}
