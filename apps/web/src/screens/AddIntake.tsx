import { addDays, type Day, today, weekDays } from "@meditime/client";
import { Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useFormat } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Stepper } from "@/shell/controls";
import { DayField, type Duration, DurationChoice, endOf } from "@/shell/DayPicker";
import { type Moment, moments } from "@/shell/moments";
import { ComingWeek } from "./IntakeEditor";
import { IntakeSummary } from "./IntakeSummary";
import type { IntakeSchedule } from "./MedicineDialog";

const modes = ["daily", "alternating", "weekdays", "every"] as const;
type Mode = (typeof modes)[number];
/** Cycle of an alternation: beyond a week it is easier to set line by line. */
const maxCycle = 7;

/** Asks how a medicine is taken in everyday words, and turns the answers into schedules. */
export function AddIntake({ name, room, onCancel, onAdd }: { name: string; room: number; onCancel: () => void; onAdd: (schedules: IntakeSchedule[]) => void }) {
  const { t, i18n } = useTranslation();
  const format = useFormat();
  const now = today();
  const week = weekDays(now);
  const [moment, setMoment] = useState<Moment>("morning");
  const [mode, setMode] = useState<Mode>("daily");
  const [count, setCount] = useState(1);
  const [cycle, setCycle] = useState([1, 0.5]);
  const [byDay, setByDay] = useState<number[]>(Array(7).fill(0));
  const [selected, setSelected] = useState<number | null>(null);
  const [interval, setInterval] = useState(2);
  const [first, setFirst] = useState<Day>(now);
  const [duration, setDuration] = useState<Duration>({ kind: "none" });

  const start = mode === "every" ? first : now;
  const end = endOf(duration, start);
  const at = (tabletCount: number, intervalDays: number, startDate: Day | null) => ({ timeOfDay: moment, tabletCount, intervalDays, startDate, endDate: end ?? null });
  const all = {
    daily: () => [at(count, 1, null)],
    alternating: () => cycle.map((tablets, i) => at(tablets, cycle.length, addDays(now, i))),
    // From the next such day: today counts.
    weekdays: () => byDay.map((tablets, i) => at(tablets, 7, week[i] < now ? addDays(week[i], 7) : week[i])),
    every: () => [at(count, interval, first)],
  }[mode]();
  // Nothing that day, or a treatment over before its turn comes.
  const schedules = all.filter((s) => s.tabletCount > 0 && !(s.startDate && s.endDate && s.startDate > s.endDate));
  const valid = schedules.length > 0 && schedules.length <= room && end !== undefined;
  const tablets = (value: number, label: string, onChange: (value: number) => void, min = 0.5) =>
    <Stepper label={label} value={value} text={value ? format.tablets(value) : "–"} step={0.5} min={min} max={99} onChange={onChange} />;
  const nth = (i: number) => (i18n.language === "fr" ? (i === 0 ? "1er" : `${i + 1}e`) : String(i + 1));

  return (
    <>
      <DialogHeader><DialogTitle>{t("intake_add.title", { name })}</DialogTitle></DialogHeader>
      <div className="rounded-xl bg-secondary px-4 py-3"><IntakeSummary schedules={schedules} className="text-base" /></div>
      <Question label={t("intake_add.moment")}>
        <Chips className="grid-cols-3" value={moment} onChange={setMoment} options={moments.map(({ id, icon: Icon }) => ({ id, label: <><Icon className="size-4.5" aria-hidden />{t(id)}</> }))} />
      </Question>
      <Question label={t("intake_add.which_days")}>
        <Chips className="grid-cols-2 sm:grid-cols-4" value={mode} onChange={setMode} options={modes.map((id) => ({ id, label: t(`intake_add.mode_${id}`) }))} />
      </Question>
      <Question label={t("intake_add.how_many")}>
        {mode === "daily" && <Row label={t("intake_editor.tablets")}>{tablets(count, t("intake_editor.tablets"), setCount)}</Row>}
        {mode === "alternating" && (
          <>
            {cycle.map((value, i) => {
              const label = t(`intake_add.nth_${moment}`, { nth: nth(i) });
              const when = i === 0 ? t("intake_add.today") : i === 1 ? t("intake_add.tomorrow") : format.fullDay(addDays(now, i));
              return <Row key={i} label={label} hint={i === cycle.length - 1 ? t("intake_add.then_again", { day: when }) : when}>{tablets(value, label, (next) => setCycle(cycle.map((x, j) => (j === i ? next : x))), 0)}</Row>;
            })}
            <div className="flex flex-wrap gap-2 pt-1">
              {cycle.length < maxCycle && <Button type="button" variant="ghost" onClick={() => setCycle([...cycle, 1])}><Plus />{t(`intake_add.add_${moment}`)}</Button>}
              {cycle.length > 2 && <Button type="button" variant="ghost" className="text-destructive" onClick={() => setCycle(cycle.slice(0, -1))}>{t("intake_add.remove_last")}</Button>}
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
                  onClick={() => { setSelected(i); if (!byDay[i]) setByDay(byDay.map((x, j) => (j === i ? 1 : x))); }}
                  className={cn("flex h-15 flex-col items-center justify-center rounded-lg outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50", byDay[i] ? "bg-secondary text-secondary-foreground" : "bg-muted text-muted-foreground", selected === i && "outline-2 outline-primary")}
                >
                  <span className="text-xs">{format.weekday(d)}</span><strong className="text-lg leading-tight">{byDay[i] ? format.tablets(byDay[i]) : "–"}</strong>
                </button>
              ))}
            </div>
            {selected !== null && <Row label={format.longWeekday(week[selected])}>{tablets(byDay[selected], format.longWeekday(week[selected]), (next) => setByDay(byDay.map((x, j) => (j === selected ? next : x))), 0)}</Row>}
          </>
        )}
        {mode === "every" && (
          <>
            <Row label={t("intake_editor.tablets")}>{tablets(count, t("intake_editor.tablets"), setCount)}</Row>
            <Row label={t("intake_add.between")}><Stepper label={t("intake_add.between")} value={interval} text={String(interval)} min={2} max={365} onChange={setInterval} /></Row>
            <Row label={t("intake_editor.first")}><div className="w-44"><DayField label={t("intake_editor.first")} value={first} onChange={setFirst} /></div></Row>
          </>
        )}
      </Question>
      <Question label={t("intake_add.how_long")}><DurationChoice value={duration} first={start} onChange={setDuration} /></Question>
      <ComingWeek schedules={schedules} />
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
        <Button key={option.id} type="button" variant={option.id === value ? "default" : "outline"} aria-pressed={option.id === value} onClick={() => onChange(option.id)} className="h-11 px-2 whitespace-normal">{option.label}</Button>
      ))}
    </div>
  );
}
