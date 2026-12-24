import { addDays, addMonths, type Day, daysBetween, monthWeeks, weekDays } from "@meditime/client";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useFormat } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Field } from "./Field";
import { Choice } from "./controls";

export function MonthNav({ month, onChange }: { month: Day; onChange: (month: Day) => void }) {
  const { t } = useTranslation();
  const format = useFormat();
  return (
    <>
      <strong className="flex-1" aria-live="polite">{format.month(month)}</strong>
      <Button type="button" variant="outline" size="icon" aria-label={t("calendar_week.previous_month")} onClick={() => onChange(addMonths(month, -1))}><ChevronLeft /></Button>
      <Button type="button" variant="outline" size="icon" aria-label={t("calendar_week.next_month")} onClick={() => onChange(addMonths(month, 1))}><ChevronRight /></Button>
    </>
  );
}

/** A month where one day is chosen. */
export function DayGrid({ value, min, max, onPick }: { value: Day; min?: Day; max?: Day; onPick: (day: Day) => void }) {
  const format = useFormat();
  const [month, setMonth] = useState(value);
  return (
    <div>
      <div className="mb-2 flex items-center gap-2"><MonthNav month={month} onChange={setMonth} /></div>
      <div aria-hidden className="grid grid-cols-7 text-center text-xs leading-6 text-muted-foreground">{weekDays(value).map((d) => <span key={d}>{format.weekday(d)}</span>)}</div>
      <div className="grid grid-cols-7 justify-items-center">
        {monthWeeks(month).flat().map((d) => d.slice(0, 7) !== month.slice(0, 7) ? <span key={d} /> : (
          <button
            key={d}
            type="button"
            aria-pressed={d === value}
            aria-label={format.fullDay(d)}
            disabled={(min !== undefined && d < min) || (max !== undefined && d > max)}
            onClick={() => onPick(d)}
            className={cn("size-9.5 rounded-full outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:text-muted-foreground/50", d === value ? "bg-primary font-bold text-primary-foreground" : "enabled:hover:bg-accent")}
          >
            {Number(d.slice(8))}
          </button>
        ))}
      </div>
    </div>
  );
}

const trigger = "h-11 w-full justify-start px-3 text-base font-normal";

/** A date in a form. `text` replaces it while the date says nothing useful. */
export function DayField({ label, value, text, max, onChange }: { label: string; value: Day; text?: string; max?: Day; onChange: (day: Day) => void }) {
  const format = useFormat();
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild><Button type="button" variant="outline" aria-label={`${label} : ${text ?? format.day(value)}`} className={cn(trigger, text && "text-muted-foreground")}>{text ?? format.shortDay(value)}</Button></PopoverTrigger>
      <PopoverContent className="w-80 max-w-[calc(100vw-2rem)] rounded-2xl p-4" aria-label={label}>
        <DayGrid value={value} max={max} onPick={(day) => { onChange(day); setOpen(false); }} />
      </PopoverContent>
    </Popover>
  );
}

/** How long a treatment lasts: without end, until a day, or for a number of days. */
export type Duration = { kind: "none" } | { kind: "until"; day: Day } | { kind: "days"; days: string };

/** Last day of the treatment; undefined while the number of days is not valid. */
export function endOf(duration: Duration, first: Day): Day | null | undefined {
  if (duration.kind === "none") return null;
  if (duration.kind === "until") return duration.day < first ? undefined : duration.day;
  const days = Number(duration.days);
  return Number.isInteger(days) && days >= 1 && days <= 3650 ? addDays(first, days - 1) : undefined;
}

export function DurationChoice({ value, first, onChange }: { value: Duration; first: Day; onChange: (duration: Duration) => void }) {
  const { t } = useTranslation();
  const format = useFormat();
  const end = endOf(value, first);
  const pick = (kind: Duration["kind"]) => {
    // The other way of saying the same end, when there is one.
    if (kind === "none") onChange({ kind });
    else if (kind === "until") onChange({ kind, day: end ?? addDays(first, 6) });
    else onChange({ kind, days: String(end ? daysBetween(first, end) + 1 : 7) });
  };
  return (
    <div className="flex flex-col gap-3">
      <Choice
        label={t("intake_editor.until")}
        value={value.kind}
        onChange={pick}
        options={[{ id: "none", label: t("intake_editor.no_end") }, { id: "until", label: t("intake_editor.until_day") }, { id: "days", label: t("intake_editor.for_days") }]}
      />
      {value.kind === "until" && <DayGrid value={value.day} min={first} onPick={(day) => onChange({ kind: "until", day })} />}
      {value.kind === "days" && <Field label={t("intake_editor.day_count")} inputMode="numeric" value={value.days} onChange={(e) => onChange({ kind: "days", days: e.target.value })} error={end === undefined ? t("intake_editor.invalid_days") : null} />}
      {value.kind !== "none" && end && <p className="text-sm">{t("intake_editor.last_day")} <strong>{format.fullDay(end)}</strong></p>}
      {value.kind === "until" && end === undefined && <p role="alert" className="text-sm text-destructive">{t("intake_editor.end_before_start")}</p>}
    </div>
  );
}

export function DurationField({ label, value, first, onChange }: { label: string; value: Duration; first: Day; onChange: (duration: Duration) => void }) {
  const { t } = useTranslation();
  const format = useFormat();
  const end = endOf(value, first);
  const text = end ? format.shortDay(end) : end === null ? t("intake_editor.no_end") : "?";
  return (
    <Popover>
      <PopoverTrigger asChild><Button type="button" variant="outline" aria-label={`${label} : ${text}`} aria-invalid={end === undefined} className={trigger}>{text}</Button></PopoverTrigger>
      <PopoverContent align="end" className="w-88 max-w-[calc(100vw-2rem)] rounded-2xl p-4" aria-label={label}>
        <DurationChoice value={value} first={first} onChange={onChange} />
      </PopoverContent>
    </Popover>
  );
}
