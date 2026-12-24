import { addDays, type Day, parseTablets, tabletsOn, today } from "@meditime/client";
import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useFormat } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Choice } from "@/shell/controls";
import { DayField, DurationField, type Duration, endOf } from "@/shell/DayPicker";
import { type Moment, moments } from "@/shell/moments";
import { AddIntake } from "./AddIntake";
import { IntakeSummary } from "./IntakeSummary";
import type { IntakeSchedule } from "./MedicineDialog";

/** The most the API accepts for one medicine. */
export const maxSchedules = 20;

/** A line as typed: it may not be valid yet. */
type Line = { key: number; timeOfDay: Moment; tablets: string; interval: string; startDate: Day | null; duration: Duration };

let lastKey = 0;
const intervalOf = (line: Line) => { const n = Number(line.interval); return Number.isInteger(n) && n >= 1 && n <= 365 ? n : null; };
/** An interval is counted from a first day; without one, today. */
const firstOf = (line: Line) => line.startDate ?? today();

function read(line: Line): IntakeSchedule | null {
  const tabletCount = parseTablets(line.tablets);
  const intervalDays = intervalOf(line);
  const endDate = endOf(line.duration, firstOf(line));
  if (tabletCount === null || intervalDays === null || endDate === undefined) return null;
  return { timeOfDay: line.timeOfDay, tabletCount, intervalDays, startDate: intervalDays > 1 ? firstOf(line) : line.startDate, endDate };
}

/** Every intake of a medicine, one line each, with what they add up to over the coming week. */
export function IntakeEditor({ name, schedules, onCancel, onDone }: { name: string; schedules: IntakeSchedule[]; onCancel: () => void; onDone: (schedules: IntakeSchedule[]) => void }) {
  const { t } = useTranslation();
  const format = useFormat();
  const toLine = (s: IntakeSchedule): Line => ({
    key: ++lastKey, timeOfDay: s.timeOfDay, tablets: format.tablets(s.tabletCount), interval: String(s.intervalDays), startDate: s.startDate,
    duration: s.endDate ? { kind: "until", day: s.endDate } : { kind: "none" },
  });
  const [lines, setLines] = useState(() => schedules.map(toLine));
  const [adding, setAdding] = useState(schedules.length === 0);
  const parsed = lines.map(read);
  const valid = parsed.filter((s) => s !== null);
  const change = (key: number, values: Partial<Line>) => setLines(lines.map((line) => (line.key === key ? { ...line, ...values } : line)));

  if (adding) {
    return (
      <AddIntake
        name={name}
        room={maxSchedules - lines.length}
        onCancel={() => (lines.length ? setAdding(false) : onCancel())}
        onAdd={(added) => { setLines([...lines, ...added.map(toLine)]); setAdding(false); }}
      />
    );
  }
  return (
    <>
      <DialogHeader><DialogTitle>{t("intake_editor.title", { name })}</DialogTitle></DialogHeader>
      <div className="rounded-xl bg-secondary px-4 py-3"><IntakeSummary schedules={valid} className="text-base" /></div>
      <ComingWeek schedules={valid} />
      <ul className="divide-y">
        {lines.map((line, i) => {
          const interval = intervalOf(line);
          const labels = { moment: t("intake_editor.moment"), tablets: t("intake_editor.tablets"), every: t("intake_editor.every"), first: t("intake_editor.first"), until: t("intake_editor.until") };
          return (
            <li key={line.key} className="relative grid grid-cols-2 items-end gap-x-2.5 gap-y-3 py-3 md:grid-cols-[minmax(0,1.7fr)_5rem_7.5rem_minmax(0,1fr)_minmax(0,1fr)_2.75rem]">
              <Cell label={labels.moment} first={i === 0} className="col-span-2 pr-13 md:col-span-1 md:pr-0">
                <Choice label={labels.moment} value={line.timeOfDay} onChange={(timeOfDay) => change(line.key, { timeOfDay })} options={moments.map(({ id }) => ({ id, label: t(id) }))} />
              </Cell>
              <Cell label={labels.tablets} first={i === 0}>
                <Input aria-label={labels.tablets} inputMode="text" value={line.tablets} aria-invalid={parseTablets(line.tablets) === null} onChange={(e) => change(line.key, { tablets: e.target.value })} />
              </Cell>
              <Cell label={labels.every} first={i === 0}>
                <div className="relative">
                  <Input aria-label={labels.every} inputMode="numeric" className="pr-14" value={line.interval} aria-invalid={interval === null} onChange={(e) => change(line.key, { interval: e.target.value })} />
                  <span aria-hidden className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground">{t("intake_editor.days", { count: interval ?? 2 })}</span>
                </div>
              </Cell>
              <Cell label={labels.first} first={i === 0}>
                {/* An everyday intake that has begun has no first day worth showing. */}
                <DayField label={labels.first} value={firstOf(line)} text={interval === 1 && firstOf(line) <= today() ? t("intake_editor.already") : undefined} onChange={(startDate) => change(line.key, { startDate })} />
              </Cell>
              <Cell label={labels.until} first={i === 0}>
                <DurationField label={labels.until} value={line.duration} first={firstOf(line)} onChange={(duration) => change(line.key, { duration })} />
              </Cell>
              <Button type="button" variant="outline" size="icon" aria-label={t("intake_editor.remove")} className="absolute top-8.5 right-0 size-11 text-destructive md:static" onClick={() => setLines(lines.filter((other) => other !== line))}><Trash2 /></Button>
            </li>
          );
        })}
      </ul>
      <Button type="button" variant="secondary" className="self-start justify-self-start" disabled={lines.length >= maxSchedules} onClick={() => setAdding(true)}><Plus />{t("intake_editor.add")}</Button>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>{t("cancel")}</Button>
        <Button type="button" disabled={valid.length < lines.length} onClick={() => onDone(valid)}>{t("intake_editor.ok")}</Button>
      </DialogFooter>
    </>
  );
}

/** A label above each field on a phone, above the first line only on a wide screen. */
function Cell({ label, first, className, children }: { label: string; first: boolean; className?: string; children: React.ReactNode }) {
  return <div className={cn("min-w-0", className)}><span aria-hidden className={cn("mb-1.5 block text-xs font-semibold text-muted-foreground", !first && "md:hidden")}>{label}</span>{children}</div>;
}

export function ComingWeek({ schedules }: { schedules: IntakeSchedule[] }) {
  const { t } = useTranslation();
  const format = useFormat();
  const days = Array.from({ length: 7 }, (_, i) => addDays(today(), i));
  const used = moments.filter(({ id }) => schedules.some((s) => s.timeOfDay === id));
  return (
    <div className="flex flex-col gap-1.5">
      <h3 className="text-sm font-semibold">{t("intake_editor.next_days")}</h3>
      <table className="w-full table-fixed rounded-xl border border-separate border-spacing-0 px-2 text-center">
        <thead>
          <tr className="text-xs text-muted-foreground">
            <td className="w-7" />
            {days.map((d, i) => <th key={d} scope="col" className={cn("py-1.5 font-normal", i === 0 && "font-bold text-secondary-foreground")}><span className="block">{format.weekday(d)}</span>{Number(d.slice(8))}</th>)}
          </tr>
        </thead>
        <tbody>
          {used.map(({ id, icon: Icon, color }) => (
            <tr key={id} className="*:border-t *:py-1.5">
              <th scope="row"><Icon className={cn("size-4.5", color)} aria-label={t(id)} /></th>
              {days.map((d) => { const count = tabletsOn(schedules.filter((s) => s.timeOfDay === id), d); return <td key={d} className="font-bold">{count ? format.tablets(count) : "–"}</td>; })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
