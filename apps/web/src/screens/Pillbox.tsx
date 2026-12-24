import { addDays, coveredUntil, type Day, today, weekDays } from "@meditime/client";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Check, Pill, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { mutations, queries, useAction } from "@/lib/client";
import { useFormat } from "@/lib/format";
import { dayIn } from "@/lib/next-path";
import { cn } from "@/lib/utils";
import { type Moment, moments } from "@/shell/moments";
import { PillIcons } from "@/shell/PillIcons";
import { Failure, Loading, Notice } from "@/shell/states";

const banner: Record<Moment, string> = { morning: "bg-red-600", noon: "bg-green-700", evening: "bg-blue-600" };

/** Fills the real pillbox: one medicine at a time, the seven boxes in front of the person. Takes the whole screen. */
export default function Pillbox() {
  const { calendarId = "", lng } = useParams();
  const { t } = useTranslation();
  const format = useFormat();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const days = weekDays(dayIn(params.get("week")) ?? today());
  const [step, setStep] = useState(0);
  const calendar = useQuery(queries.calendar(calendarId));
  const schedule = useQuery(queries.schedule(calendarId, days[0]));

  const steps = schedule.data ? moments.flatMap(({ id }) => {
    const intakes = schedule.data.intakes.filter((i) => i.timeOfDay === id);
    return [...new Set(intakes.map((i) => i.medicineId))].map((medicineId) => {
      const own = intakes.filter((i) => i.medicineId === medicineId);
      return { moment: id, medicineId, name: own[0].name, doseMg: own[0].doseMg, count: (day: Day) => own.find((i) => i.date === day)?.tabletCount ?? 0 };
    });
  }) : [];
  const back = `/${lng}/calendar/${calendarId}?day=${days.includes(today()) ? today() : days[0]}`;
  const last = steps.length;
  const move = useCallback((by: number) => setStep((now) => Math.min(last, Math.max(0, now + by))), [last]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowRight") move(1);
      else if (event.key === "ArrowLeft") move(-1);
      else if (event.key === "Escape") void navigate(back);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [move, navigate, back]);

  const failed = [calendar, schedule].find((query) => query.isError && !query.data);
  if (failed) return <Failure error={failed.error} onRetry={() => { void calendar.refetch(); void schedule.refetch(); }} />;
  if (!calendar.data || !schedule.data) return <Loading />;
  if (steps.length === 0) return <Notice icon={Pill} title={t("pillbox.empty")} actions={<Button asChild><Link to={back}>{t("pillbox.back")}</Link></Button>}>{format.week(days[0], days[6])}</Notice>;
  if (step === last) return <Finish calendar={calendar.data} days={days} back={back} onRestart={() => setStep(0)} />;

  const { moment, name, doseMg, count } = steps[step];
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="text-center text-white">
        <p className={cn("py-2.5 text-xl font-bold", banner[moment])}>{t(moment)}</p>
        <div className="flex items-center bg-neutral-950 px-2 py-2.5 sm:px-8">
          <Link to={back} aria-label={t("pillbox.leave")} className="grid size-11 shrink-0 place-items-center rounded-lg hover:bg-white/15"><X className="size-6" /></Link>
          <h1 aria-live="polite" className="min-w-0 flex-1 pr-11 text-2xl font-bold break-words">{name}{doseMg !== null && ` (${format.dose(doseMg)})`}</h1>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 pb-6 sm:px-8">
        <ol className="my-auto grid grid-cols-4 gap-3 py-6 sm:grid-cols-7 lg:gap-5">
          {days.map((day) => (
            <li key={day} className="text-center">
              <p className={cn("text-lg leading-tight font-bold", day === today() && "text-secondary-foreground")}>{format.weekday(day)}</p>
              <p className="mb-2 text-sm text-muted-foreground">{format.numericDay(day)}</p>
              <div className={cn("grid aspect-square place-items-center rounded-2xl border bg-card p-1.5", day === today() && "border-primary ring-2 ring-primary")}>{count(day) > 0 && <PillIcons count={count(day)} />}</div>
            </li>
          ))}
        </ol>
        <nav className="flex items-center justify-between gap-3">
          <Button size="lg" variant="outline" disabled={step === 0} onClick={() => move(-1)}><ArrowLeft />{t("pillbox.previous")}</Button>
          <p className="text-center text-muted-foreground">{t("pillbox.step", { step: step + 1, count: last })}<span className="hidden text-sm lg:block">{t("pillbox.keyboard")}</span></p>
          <Button size="lg" onClick={() => move(1)}>{t("pillbox.next")}<ArrowRight /></Button>
        </nav>
      </main>
    </div>
  );
}

type Calendar = { id: string; name: string; role: string; stockDecrement: "daily" | "pillbox" };

/** After the last medicine: what will run short, and the tablets leave the stock once this is confirmed. */
function Finish({ calendar, days, back, onRestart }: { calendar: Calendar; days: Day[]; back: string; onRestart: () => void }) {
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
    <main className="mx-auto flex min-h-dvh max-w-5xl flex-col justify-center gap-10 px-6 py-10 lg:flex-row lg:items-center lg:gap-18">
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
        <Button variant="ghost" className="-ml-4" onClick={onRestart}>{t("pillbox.again")}</Button>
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
    </main>
  );
}
