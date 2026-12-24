import { addDays, coveredUntil, type Day, today, weekDays } from "@meditime/client";
import { useQuery } from "@tanstack/react-query";
import { Check } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { mutations, queries, useAction } from "@/lib/client";
import { useFormat } from "@/lib/format";
import { dayIn } from "@/lib/next-path";
import { Failure, Loading } from "@/shell/states";
import { PillboxSteps } from "./PillboxSteps";

export default function Pillbox() {
  const { calendarId = "", lng } = useParams();
  const [params] = useSearchParams();
  const days = weekDays(dayIn(params.get("week")) ?? today());
  const calendar = useQuery(queries.calendar(calendarId));
  const schedule = useQuery(queries.schedule(calendarId, days[0]));
  const failed = [calendar, schedule].find((query) => query.isError && !query.data);
  if (failed) return <Failure error={failed.error} onRetry={() => { void calendar.refetch(); void schedule.refetch(); }} />;
  if (!calendar.data || !schedule.data) return <Loading />;
  const back = `/${lng}/calendar/${calendarId}?day=${days.includes(today()) ? today() : days[0]}`;
  return <PillboxSteps intakes={schedule.data.intakes} days={days} name={calendar.data.name} back={back} summary={(again) => <Finish calendar={calendar.data} days={days} back={back} again={again} />} />;
}

type Calendar = { id: string; name: string; role: string; stockDecrement: "daily" | "pillbox" };

/** After the last medicine: what will run short, and the tablets leave the stock once this is confirmed. */
function Finish({ calendar, days, back, again }: { calendar: Calendar; days: Day[]; back: string; again: ReactNode }) {
  const { t } = useTranslation();
  const format = useFormat();
  const navigate = useNavigate();
  const counted = calendar.stockDecrement === "pillbox";
  const pillbox = useQuery({ ...queries.pillbox(calendar.id, days[0]), enabled: counted });
  const medicines = useQuery({ ...queries.medicines(calendar.id), enabled: counted });
  const fill = useAction(mutations.fillPillbox(calendar.id));
  const restore = useAction(mutations.restorePillbox(calendar.id));
  const failed = [pillbox, medicines].find((query) => query.isError && !query.data);
  if (failed) return <Failure error={failed.error} onRetry={() => { void pillbox.refetch(); void medicines.refetch(); }} />;
  if (counted && (!pillbox.data || !medicines.data)) return <Loading />;

  const done = pillbox.data?.fill;
  const mayFill = counted && !done && calendar.role !== "viewer";
  const short = !mayFill ? [] : pillbox.data!.medicines.flatMap((need) => {
    const medicine = medicines.data!.find((m) => m.id === need.id);
    if (!medicine) return [];
    const left = Math.round((need.stock - need.tablets) * 100) / 100;
    if (left < 0) return [{ ...need, left, box: medicine.boxCapacity, note: t("pillbox.short_from", { date: format.day(addDays(coveredUntil(medicine, days[0]) ?? days[6], 1)) }) }];
    const until = coveredUntil({ ...medicine, stock: left }, addDays(days[6], 1));
    return until && left <= medicine.stockAlertThreshold ? [{ ...need, left, box: medicine.boxCapacity, note: t("shopping.enough_until", { date: format.day(until) }) }] : [];
  });
  const validate = () => fill.mutate(days[0], {
    onSuccess: ({ fill: { id } }) => {
      toast.success(t("pillbox.validated"), { action: { label: t("cancel"), onClick: () => restore.mutate(id) } });
      void navigate(back);
    },
  });
  return (
    <>
      <div className="flex flex-1 flex-col items-start gap-4">
        <h1 className="text-4xl font-extrabold tracking-tight">{t("pillbox.finished")}</h1>
        <p className="text-lg leading-relaxed text-muted-foreground">
          {t("pillbox.for_week", { name: calendar.name, week: format.weekRange(days[0], days[6]) })}{" "}
          {done ? t("pillbox.already", { date: format.day(today(new Date(done.preparedAt))) })
            : short.length > 0 ? t("stock_alert_line.several", { count: short.length })
            : mayFill ? t("pillbox.enough") : ""}
        </p>
        {mayFill
          ? <Button size="lg" disabled={fill.isPending} onClick={validate}><Check />{t("pillbox.validate")}</Button>
          : <Button size="lg" asChild><Link to={back}>{t("pillbox.back")}</Link></Button>}
        {again}
      </div>
      {short.length > 0 && (
        <ul className="flex-1 divide-y rounded-xl border bg-card px-6 py-2 shadow-xs">
          {short.map((medicine) => (
            <li key={medicine.id} className="flex flex-col gap-2 py-4">
              <p className="flex flex-wrap justify-between gap-x-3 font-bold">
                <span className="break-words">{medicine.name}</span>
                <span className={medicine.left < 0 ? "text-destructive" : "text-warning-foreground"}>
                  {t(medicine.left < 0 ? "medicine_list.missing" : "pillbox.left", { count: Math.ceil(Math.abs(medicine.left)), tablets: medicine.left === 0 ? 0 : format.tablets(Math.abs(medicine.left)) })}
                </span>
              </p>
              <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-amber-600" style={{ width: `${Math.min(100, Math.max(0, (medicine.left / medicine.box) * 100))}%` }} /></div>
              <p className="text-sm text-muted-foreground">{medicine.note}</p>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
