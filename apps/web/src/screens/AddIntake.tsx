import { addDays, firstAnswers, stepOf, usualCount, type Form, type IntakeAnswers, intakeModes, type IntakeSchedule, maxCycle, parseTablets, schedulesFrom, today, weekDays } from "@meditime/client";
import { Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useFormat } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Stepper } from "@/shell/controls";
import { DayField, DurationChoice } from "@/shell/DayPicker";
import { moments } from "@/shell/moments";
import { ComingWeek } from "./IntakeEditor";
import { IntakeSummary } from "./IntakeSummary";

/** Asks how a medicine is taken in everyday words, and turns the answers into schedules. */
export function AddIntake({ name, form, room, onCancel, onAdd }: { name: string; form: Form; room: number; onCancel: () => void; onAdd: (schedules: IntakeSchedule[]) => void }) {
  const { t } = useTranslation();
  const format = useFormat();
  const now = today();
  const week = weekDays(now);
  const [answers, setAnswers] = useState(() => firstAnswers(form));
  const answer = (change: Partial<IntakeAnswers>) => setAnswers({ ...answers, ...change });
  const { moment, mode, count, cycle, byDay, interval, first, duration } = answers;
  const [selected, setSelected] = useState<number | null>(null);
  const { schedules, start, ended } = schedulesFrom(answers);
  const valid = schedules.length > 0 && schedules.length <= room && ended;
  const unit = format.unit(form);
  const tablets = (value: number, label: string, onChange: (value: number) => void, min = stepOf(form)) =>
    <Stepper label={label} value={value} text={value ? format.amount(value, form) : "–"} step={stepOf(form)} min={min} max={99} parse={parseTablets} onChange={onChange} />;

  return (
    <>
      <DialogHeader><DialogTitle>{t("intake_add.title", { name })}</DialogTitle></DialogHeader>
      <div className="rounded-xl bg-secondary px-4 py-3"><IntakeSummary schedules={schedules} form={form} className="text-base" /></div>
      <Question label={t("intake_add.moment")}>
        <Chips className="grid-cols-3 sm:grid-cols-5" value={moment} onChange={(id) => answer({ moment: id })} options={moments.map(({ id, icon: Icon }) => ({ id, label: <><Icon className="size-4.5" aria-hidden />{t(id)}</> }))} />
      </Question>
      <Question label={t("intake_add.which_days")}>
        <Chips className="grid-cols-2 sm:grid-cols-4" value={mode} onChange={(id) => answer({ mode: id })} options={intakeModes.map((id) => ({ id, label: t(`intake_add.mode_${id}`) }))} />
      </Question>
      <Question label={t("intake_add.how_many")}>
        {mode === "daily" && <Row label={unit}>{tablets(count, unit, (next) => answer({ count: next }))}</Row>}
        {mode === "alternating" && (
          <>
            {cycle.map((value, i) => {
              const label = t(`intake_add.nth_${moment}`, { nth: format.nth(i + 1) });
              const when = i === 0 ? t("intake_add.today") : i === 1 ? t("intake_add.tomorrow") : format.fullDay(addDays(now, i));
              return <Row key={i} label={label} hint={i === cycle.length - 1 ? t("intake_add.then_again", { day: when }) : when}>{tablets(value, label, (next) => answer({ cycle: cycle.map((x, j) => (j === i ? next : x)) }), 0)}</Row>;
            })}
            <div className="flex flex-wrap gap-2 pt-1">
              {cycle.length < maxCycle && <Button type="button" variant="ghost" onClick={() => answer({ cycle: [...cycle, usualCount(form)] })}><Plus />{t(`intake_add.add_${moment}`)}</Button>}
              {cycle.length > 2 && <Button type="button" variant="ghost" className="text-destructive" onClick={() => answer({ cycle: cycle.slice(0, -1) })}>{t("intake_add.remove_last")}</Button>}
            </div>
          </>
        )}
        {mode === "weekdays" && (
          <>
            <div className="grid grid-cols-7 gap-1.5">
              {week.map((d, i) => (
                <button
                  key={d}
                  type="button"
                  aria-pressed={byDay[i] > 0}
                  aria-label={`${format.longWeekday(d)} : ${byDay[i] ? format.tablets(byDay[i]) : "–"}`}
                  // A first touch takes the day in; the steppers below then change it.
                  onClick={() => { setSelected(i); if (!byDay[i]) answer({ byDay: byDay.map((x, j) => (j === i ? usualCount(form) : x)) }); }}
                  className={cn("flex h-15 flex-col items-center justify-center rounded-lg outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50", byDay[i] ? "bg-secondary text-secondary-foreground" : "bg-muted text-muted-foreground", selected === i && "outline-2 outline-primary")}
                >
                  <span className="text-xs">{format.weekday(d)}</span><strong className="text-lg leading-tight">{byDay[i] ? format.tablets(byDay[i]) : "–"}</strong>
                </button>
              ))}
            </div>
            {selected !== null && <Row label={format.longWeekday(week[selected])}>{tablets(byDay[selected], format.longWeekday(week[selected]), (next) => answer({ byDay: byDay.map((x, j) => (j === selected ? next : x)) }), 0)}</Row>}
          </>
        )}
        {mode === "every" && (
          <>
            <Row label={unit}>{tablets(count, unit, (next) => answer({ count: next }))}</Row>
            <Row label={t("intake_add.between")}><Stepper label={t("intake_add.between")} value={interval} text={String(interval)} min={2} max={365} onChange={(next) => answer({ interval: next })} /></Row>
            <Row label={t("intake_editor.first")}><div className="w-44"><DayField label={t("intake_editor.first")} value={first} onChange={(day) => answer({ first: day })} /></div></Row>
          </>
        )}
      </Question>
      <Question label={t("intake_add.how_long")}><DurationChoice value={duration} first={start} onChange={(next) => answer({ duration: next })} /></Question>
      <ComingWeek schedules={schedules} form={form} />
      {schedules.length > room && <p role="alert" className="text-sm text-destructive">{t("intake_add.too_many")}</p>}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>{t("cancel")}</Button>
        <Button type="button" disabled={!valid} onClick={() => onAdd(schedules)}>{t("intake_add.submit", { count: Math.max(1, schedules.length) })}</Button>
      </DialogFooter>
    </>
  );
}

function Question({ label, children }: { label: string; children: React.ReactNode }) {
  return <section className="flex flex-col gap-2"><h3 className="text-sm font-semibold">{label}</h3>{children}</section>;
}

function Row({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 border-b py-2 last:border-b-0">
      <div className="min-w-0 flex-1"><p className="font-semibold">{label}</p>{hint && <p className="text-sm text-muted-foreground">{hint}</p>}</div>
      {children}
    </div>
  );
}

function Chips<T extends string>({ options, value, onChange, className }: { options: { id: T; label: React.ReactNode }[]; value: T; onChange: (id: T) => void; className?: string }) {
  return (
    <div className={cn("grid gap-2", className)}>
      {options.map((option) => (
        <Button key={option.id} type="button" variant={option.id === value ? "default" : "outline"} aria-pressed={option.id === value} onClick={() => onChange(option.id)} className="h-auto min-h-11 px-2 py-1.5 whitespace-normal">{option.label}</Button>
      ))}
    </div>
  );
}
