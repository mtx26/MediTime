import { addDays, type Day, type Form, monthWeeks, today, weekDays, dayIn } from "@meditime/client";
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useFormat } from "@/lib/format";
import { cn } from "@/lib/utils";
import { MonthNav } from "@/shell/DayPicker";
import { type Moment, moments } from "@/shell/moments";
import { Skeleton } from "@/shell/states";

export type Intake = { date: Day; timeOfDay: Moment; medicineId: string; name: string; form: Form; inPillbox: boolean; doseMg: number | null; tabletCount: number };

/** The day on screen. In the address, so that reloading or sharing it opens the same week. */
export function useShownDay() {
  const [params, setParams] = useSearchParams();
  const day = dayIn(params.get("day")) ?? today();
  return { day, show: (next: Day) => setParams(next === today() ? {} : { day: next }, { replace: true }) };
}

/**
 * A pillbox grid on a wide screen, one day at a time on a phone.
 * `loading`: the week is on its way and `intakes` are those of the week shown before. They give the skeleton its shape, while the way to other weeks stays usable.
 */
export function WeekView({ intakes, loading = false, day, onShow }: { intakes: Intake[]; loading?: boolean; day: Day; onShow: (day: Day) => void }) {
  const { t } = useTranslation();
  const format = useFormat();
  const now = today();
  const days = weekDays(day);
  // The same lines on the same days of the week, as this week will most likely have.
  const shown = loading ? intakes.map((i) => ({ ...i, date: days[weekDays(i.date).indexOf(i.date)] })) : intakes;
  const at = (date: Day, moment: Moment) => shown.filter((i) => i.date === date && i.timeOfDay === moment);
  // A moment nobody takes anything at has no row.
  const used = moments.filter(({ id }) => shown.some((i) => i.timeOfDay === id));
  const dayIsEmpty = !shown.some((i) => i.date === day);
  return (
    <section className="rounded-xl border bg-card p-3 shadow-xs sm:p-5" aria-busy={loading}>
      <div data-tour="week" className="mb-4 flex flex-wrap items-center gap-2">
        <WeekPicker day={day} onPick={onShow} />
        <div className="ml-auto flex gap-2">
          <Button variant="outline" size="icon" aria-label={t("calendar_week.previous")} onClick={() => onShow(addDays(day, -7))}><ChevronLeft /></Button>
          <Button variant="outline" onClick={() => onShow(now)}>{t("calendar_week.today")}</Button>
          <Button variant="outline" size="icon" aria-label={t("calendar_week.next")} onClick={() => onShow(addDays(day, 7))}><ChevronRight /></Button>
        </div>
      </div>

      {/* Wide screen: the pillbox, one column a day. */}
      <div className="max-lg:hidden">
      <Skeleton when={loading}>
      <table className="w-full table-fixed border-separate border-spacing-2">
        <thead>
          <tr>
            <td className="w-26" />
            {days.map((d) => (
              <th key={d} scope="col" aria-current={d === now ? "date" : undefined} className={cn("rounded-lg py-1.5 font-normal", d === now && "bg-primary text-primary-foreground")}>
                <span className="block text-sm">{format.weekday(d)}</span><strong className="block text-lg leading-tight">{Number(d.slice(8))}</strong>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {used.map(({ id, icon: Icon, color }) => (
            <tr key={id}>
              <th scope="row" className="text-left align-middle"><span className="flex items-center gap-2 text-sm font-bold"><Icon className={cn("size-5 shrink-0", color)} aria-hidden />{t(id)}</span></th>
              {days.map((d) => (
                <td key={d} className={cn("h-18 rounded-lg p-2.5 align-top", d === now ? "bg-secondary" : "bg-slot")}>
                  <ul className="flex flex-col gap-1.5 text-[0.8125rem] leading-snug">
                    {at(d, id).map((intake) => (
                      <li key={intake.medicineId} className="flex flex-wrap justify-between gap-x-1.5">
                        <span className="min-w-0 break-words" title={format.dose(intake.doseMg) || undefined}>{intake.name}</span>
                        <strong className={cn("ml-auto text-right text-[0.9375rem]", color)}>{format.amount(intake.tabletCount, intake.form)}</strong>
                      </li>
                    ))}
                  </ul>
                </td>
              ))}
            </tr>
          ))}
          {used.length === 0 && <tr><td colSpan={8} className="py-6 text-center text-muted-foreground">{t("calendar_week.nothing_week")}</td></tr>}
        </tbody>
      </table>
      </Skeleton>
      </div>

      {/* Phone: the week as a strip, then the chosen day. */}
      <div className="lg:hidden">
        <div className="grid grid-cols-7 gap-1">
          {days.map((d) => (
            <button key={d} type="button" aria-pressed={d === day} aria-label={format.fullDay(d)} onClick={() => onShow(d)} className={cn("rounded-lg py-1.5", d === day ? "bg-primary text-primary-foreground" : d === now ? "bg-secondary" : "hover:bg-accent")}>
              <span className="block text-xs">{format.weekday(d)}</span><strong className="block text-lg leading-tight">{Number(d.slice(8))}</strong>
            </button>
          ))}
        </div>
        <h2 className="mt-5 mb-1 text-xl font-extrabold tracking-tight">{format.fullDay(day)}</h2>
        <Skeleton when={loading}>
        {dayIsEmpty && <p className="py-3 text-muted-foreground">{t("calendar_week.nothing")}</p>}
        {moments.map(({ id, icon: Icon, color }) => at(day, id).length > 0 && (
          <section key={id} className="mt-3">
            <h3 className="flex items-center gap-2 font-bold"><Icon className={cn("size-5", color)} aria-hidden />{t(id)}</h3>
            <ul className="divide-y">
              {at(day, id).map((intake) => (
                <li key={intake.medicineId} className="flex items-center gap-3 py-2.5">
                  <div className="min-w-0 flex-1"><p className="font-semibold break-words">{intake.name}</p><p className="text-sm text-muted-foreground">{format.dose(intake.doseMg)}</p></div>
                  <strong className={cn("text-right text-xl", color)}>{format.amount(intake.tabletCount, intake.form)}</strong>
                </li>
              ))}
            </ul>
          </section>
        ))}
        </Skeleton>
      </div>
    </section>
  );
}

/** The date opens a month; each row is a week. */
function WeekPicker({ day, onPick }: { day: Day; onPick: (day: Day) => void }) {
  const { t } = useTranslation();
  const format = useFormat();
  const [month, setMonth] = useState<Day | null>(null);
  const shown = month ?? day;
  const current = weekDays(day);
  return (
    <Popover open={month !== null} onOpenChange={(open) => setMonth(open ? day : null)}>
      <PopoverTrigger asChild>
        <Button variant="outline" className="h-auto min-h-10 py-1.5 text-base font-bold whitespace-normal">
          <CalendarDays className="text-secondary-foreground" />{format.week(current[0], current[6])}<ChevronDown className="text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-90 max-w-[calc(100vw-2rem)] rounded-2xl p-4" aria-label={t("calendar_week.choose")}>
        <div className="mb-3 flex items-center gap-2">
          <MonthNav month={shown} onChange={setMonth} />
        </div>
        <div aria-hidden className="mb-1 grid grid-cols-7 text-center text-xs text-muted-foreground">{current.map((d) => <span key={d}>{format.weekday(d)}</span>)}</div>
        {monthWeeks(shown).map((week) => {
          const selected = week[0] === current[0];
          return (
            <button
              key={week[0]}
              type="button"
              aria-pressed={selected}
              aria-label={format.week(week[0], week[6])}
              onClick={() => { onPick(week.includes(today()) ? today() : week[0]); setMonth(null); }}
              className={cn("grid h-10.5 w-full grid-cols-7 items-center rounded-lg text-center text-[0.9375rem]", selected ? "bg-primary font-bold text-primary-foreground" : "font-medium hover:bg-accent")}
            >
              {week.map((d) => <span key={d} className={cn(!selected && d.slice(0, 7) !== shown.slice(0, 7) && "text-muted-foreground/70")}>{Number(d.slice(8))}</span>)}
            </button>
          );
        })}
      </PopoverContent>
    </Popover>
  );
}
