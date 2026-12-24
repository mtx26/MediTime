import { type Day, today } from "@meditime/client";
import { ArrowLeft, ArrowRight, Pill, X } from "lucide-react";
import { type ReactNode, useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useFormat } from "@/lib/format";
import { cn } from "@/lib/utils";
import { type Moment, moments } from "@/shell/moments";
import { PillIcons } from "@/shell/PillIcons";
import { Notice } from "@/shell/states";
import type { Intake } from "./WeekView";

const banner: Record<Moment, string> = { morning: "bg-red-600", noon: "bg-green-700", evening: "bg-blue-600" };

/** Fills the real pillbox: one medicine at a time, the seven boxes in front of the person. Takes the whole screen. */
export function PillboxSteps({ intakes, days, name: calendarName, back, summary }: {
  intakes: Intake[]; days: Day[]; name: string; back: string; /** Shown under the title once every medicine was seen. */ summary?: (again: ReactNode) => ReactNode;
}) {
  const { t } = useTranslation();
  const format = useFormat();
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const steps = moments.flatMap(({ id }) => {
    const own = intakes.filter((i) => i.timeOfDay === id);
    return [...new Set(own.map((i) => i.medicineId))].map((medicineId) => {
      const mine = own.filter((i) => i.medicineId === medicineId);
      return { moment: id, name: mine[0].name, doseMg: mine[0].doseMg, count: (day: Day) => mine.find((i) => i.date === day)?.tabletCount ?? 0 };
    });
  });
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

  if (steps.length === 0) return <Notice icon={Pill} title={t("pillbox.empty")} actions={<Button asChild><Link to={back}>{t("pillbox.back")}</Link></Button>}>{format.week(days[0], days[6])}</Notice>;
  if (step === last) {
    const again = <Button variant="ghost" className="-ml-4" onClick={() => setStep(0)}>{t("pillbox.again")}</Button>;
    return (
      <main className="mx-auto flex min-h-dvh max-w-5xl flex-col justify-center gap-10 px-6 py-10 lg:flex-row lg:items-center lg:gap-18">
        {summary?.(again) ?? (
          <div className="flex flex-1 flex-col items-start gap-4">
            <h1 className="text-4xl font-extrabold tracking-tight">{t("pillbox.finished")}</h1>
            <p className="text-lg text-muted-foreground">{t("pillbox.for_week", { name: calendarName, week: format.weekRange(days[0], days[6]) })}</p>
            <Button size="lg" asChild><Link to={back}>{t("pillbox.back")}</Link></Button>
            {again}
          </div>
        )}
      </main>
    );
  }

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
