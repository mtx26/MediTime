import { type Day, dayIn, leftEmpty, shortAfterFilling, today, weekDays } from "@meditime/client";
import { useQuery } from "@tanstack/react-query";
import { Check } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { mutations, queries, useAction } from "@/lib/client";
import { useFormat } from "@/lib/format";
import { Failure, Skeleton } from "@/shell/states";
import { PillboxSteps } from "./PillboxSteps";
import { useRefill } from "./stock";

export default function Pillbox() {
  const [params] = useSearchParams();
  const medicineId = params.get("medicine");
  if (medicineId) return <Completion medicineId={medicineId} />;
  return <Week />;
}

function Week() {
  const { calendarId = "", lng } = useParams();
  const [params] = useSearchParams();
  const days = weekDays(dayIn(params.get("week")) ?? today());
  const calendar = useQuery(queries.calendar(calendarId));
  const schedule = useQuery(queries.schedule(calendarId, days[0]));
  const failed = [calendar, schedule].find((query) => query.isError && !query.data);
  if (failed) return <Failure error={failed.error} onRetry={() => { void calendar.refetch(); void schedule.refetch(); }} />;
  if (!calendar.data || !schedule.data) return <Skeleton><Week /></Skeleton>;
  const back = `/${lng}/calendar/${calendarId}?day=${days.includes(today()) ? today() : days[0]}`;
  return <PillboxSteps intakes={schedule.data.intakes} days={days} name={calendar.data.name} back={back} summary={(again) => <Finish calendar={calendar.data} days={days} back={back} again={again} />} />;
}

/** The last pillbox was filled without enough of a medicine, bought since: only the boxes left empty. */
function Completion({ medicineId }: { medicineId: string }) {
  const { calendarId = "", lng } = useParams();
  const { t } = useTranslation();
  const format = useFormat();
  const navigate = useNavigate();
  const { refill, busy } = useRefill(calendarId);
  const calendar = useQuery(queries.calendar(calendarId));
  const medicines = useQuery(queries.medicines(calendarId));
  const history = useQuery(queries.pillboxHistory(calendarId));
  const days = weekDays(history.data?.[0]?.weekStart ?? today());
  const schedule = useQuery({ ...queries.schedule(calendarId, days[0]), enabled: !!history.data });
  const all = [calendar, medicines, history, schedule];
  const failed = all.find((query) => query.isError && !query.data);
  if (failed) return <Failure error={failed.error} onRetry={() => all.forEach((query) => void query.refetch())} />;
  // Which boxes were left empty is not known yet: the skeleton is the one of a whole week.
  if (!calendar.data || !medicines.data || !history.data || !schedule.data) return <Skeleton><Week /></Skeleton>;

  const back = `/${lng}/calendar/${calendarId}/boxes`;
  const medicine = medicines.data.find((m) => m.id === medicineId);
  const missing = medicine && history.data.length > 0 ? Math.max(0, -medicine.stock) : 0;
  const canEdit = calendar.data.role !== "viewer";
  const bought = () => { if (medicine) refill(medicine); void navigate(back); };
  return (
    <PillboxSteps
      intakes={leftEmpty(schedule.data.intakes.filter((i) => i.medicineId === medicineId), missing)}
      days={days} name={calendar.data.name} back={back}
      note={t("pillbox.missing_ones", { tablets: format.amount(missing, medicine?.form) })}
      summary={(again) => (
        <div className="flex flex-1 flex-col items-start gap-4">
          <h1 className="text-4xl font-extrabold tracking-tight">{t("pillbox.completed")}</h1>
          <p className="text-lg leading-relaxed text-muted-foreground">{t("pillbox.completed_text")}</p>
          {canEdit && <Button size="lg" disabled={busy} onClick={bought}><Check />{t("medicine_list.refill")}</Button>}
          {again}
        </div>
      )}
    />
  );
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
  // Drawn as when nothing is counted: the same title, sentence and button.
  if (counted && (!pillbox.data || !medicines.data)) return <Skeleton><Finish calendar={{ ...calendar, stockDecrement: "daily" }} days={days} back={back} again={again} /></Skeleton>;

  const done = pillbox.data?.fill;
  const mayFill = counted && !done && calendar.role !== "viewer";
  const short = mayFill ? shortAfterFilling(pillbox.data!.medicines, medicines.data!, days[0]) : [];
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
                  {medicine.left < 0
                    ? t("medicine_list.missing", { quantity: format.quantity(-medicine.left, medicine.form) })
                    : t("pillbox.left", { count: Math.ceil(medicine.left), tablets: medicine.left === 0 ? 0 : format.amount(medicine.left, medicine.form) })}
                </span>
              </p>
              <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-amber-600" style={{ width: `${Math.min(100, Math.max(0, (medicine.left / medicine.box) * 100))}%` }} /></div>
              <p className="text-sm text-muted-foreground">{t(medicine.left < 0 ? "pillbox.short_from" : "shopping.enough_until", { date: format.day(medicine.day) })}</p>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
