import { addDays, type Day, monthWeeks, today, weekDays } from "@meditime/client";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, ClipboardList, Ellipsis, History, Pencil, Pill, Trash2, TriangleAlert, Undo2 } from "lucide-react";
import { type FormEvent, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { mutations, queries, useAction } from "@/lib/client";
import { useFormat } from "@/lib/format";
import { dayIn } from "@/lib/next-path";
import { cn } from "@/lib/utils";
import { Field } from "@/shell/Field";
import { MonthNav } from "@/shell/DayPicker";
import { moments } from "@/shell/moments";
import { PageHeader } from "@/shell/Shell";
import { Failure, Loading } from "@/shell/states";
import { useLowStock, useLowStockText } from "./stock";

/** A calendar is its week, and nothing else: a pillbox grid on a wide screen, one day at a time on a phone. */
export default function CalendarWeek() {
  const { calendarId = "", lng } = useParams();
  const { t } = useTranslation();
  const format = useFormat();
  const [params, setParams] = useSearchParams();
  const now = today();
  // In the address, so that reloading or sharing it opens the same week.
  const day = dayIn(params.get("day")) ?? now;
  const show = (next: Day) => setParams(next === now ? {} : { day: next }, { replace: true });
  const days = weekDays(day);

  const calendar = useQuery(queries.calendar(calendarId));
  // One entry per week in the cache; the previous week stays on screen while the next loads.
  const schedule = useQuery({ ...queries.schedule(calendarId, days[0]), placeholderData: keepPreviousData });
  const byPillbox = calendar.data?.stockDecrement === "pillbox";
  const pillbox = useQuery({ ...queries.pillbox(calendarId, days[0]), enabled: byPillbox });
  const low = useLowStock(calendar.data);
  const lowText = useLowStockText();

  const failed = [calendar, schedule].find((query) => query.isError && !query.data);
  if (failed) return <Failure error={failed.error} onRetry={() => { void calendar.refetch(); void schedule.refetch(); }} />;
  if (!calendar.data || !schedule.data) return <Loading />;

  const at = (date: Day, moment: string) => schedule.isPlaceholderData ? [] : schedule.data.intakes.filter((i) => i.date === date && i.timeOfDay === moment);
  const dayIsEmpty = !schedule.isPlaceholderData && !schedule.data.intakes.some((i) => i.date === day);
  return (
    <>
      <PageHeader title={calendar.data.name} back={{ to: `/${lng}/calendars`, label: t("calendar_list.title") }} menu={<Actions calendar={calendar.data} />}>
        <Button variant="outline" asChild><Link to={`pillbox?week=${days[0]}`}><Pill />{t(calendar.data.role === "viewer" || pillbox.data?.fill ? "pillbox.see" : "pillbox.fill")}</Link></Button>
        <Button variant="outline" asChild><Link to="boxes"><ClipboardList />{t("medicine_list.title")}</Link></Button>
      </PageHeader>
      {low.length > 0 && (
        <Link to="stock-alerts" className="flex items-center gap-2.5 rounded-xl bg-warning px-4 py-3.5 text-sm font-semibold text-warning-foreground hover:opacity-90">
          <TriangleAlert className="size-4.5 shrink-0" aria-hidden /><span className="flex-1">{lowText(low)}</span><ChevronRight className="size-4.5 shrink-0" aria-hidden />
        </Link>
      )}
      <section className="rounded-xl border bg-card p-3 shadow-xs sm:p-5" aria-busy={schedule.isPlaceholderData}>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <WeekPicker day={day} onPick={show} />
          <div className="ml-auto flex gap-2">
            <Button variant="outline" size="icon" aria-label={t("calendar_week.previous")} onClick={() => show(addDays(day, -7))}><ChevronLeft /></Button>
            <Button variant="outline" onClick={() => show(now)}>{t("calendar_week.today")}</Button>
            <Button variant="outline" size="icon" aria-label={t("calendar_week.next")} onClick={() => show(addDays(day, 7))}><ChevronRight /></Button>
          </div>
        </div>

        {/* Wide screen: the pillbox, one column a day. */}
        <table className="hidden w-full table-fixed border-separate border-spacing-2 lg:table">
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
            {moments.map(({ id, icon: Icon, color }) => (
              <tr key={id}>
                <th scope="row" className="text-left align-middle"><span className="flex items-center gap-2 text-sm font-bold"><Icon className={cn("size-5 shrink-0", color)} aria-hidden />{t(id)}</span></th>
                {days.map((d) => (
                  <td key={d} className={cn("h-18 rounded-lg p-2.5 align-top", d === now ? "bg-secondary" : "bg-slot")}>
                    <ul className="flex flex-col gap-1.5 text-[0.8125rem] leading-snug">
                      {at(d, id).map((intake) => (
                        <li key={intake.medicineId} className="flex gap-1.5">
                          <span className="min-w-0 flex-1 break-words" title={format.dose(intake.doseMg) || undefined}>{intake.name}</span>
                          <strong className={cn("text-[0.9375rem]", color)}>{format.tablets(intake.tabletCount)}</strong>
                        </li>
                      ))}
                    </ul>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>

        {/* Phone: the week as a strip, then the chosen day. */}
        <div className="lg:hidden">
          <div className="grid grid-cols-7 gap-1">
            {days.map((d) => (
              <button key={d} type="button" aria-pressed={d === day} aria-label={format.fullDay(d)} onClick={() => show(d)} className={cn("rounded-lg py-1.5", d === day ? "bg-primary text-primary-foreground" : d === now ? "bg-secondary" : "hover:bg-accent")}>
                <span className="block text-xs">{format.weekday(d)}</span><strong className="block text-lg leading-tight">{Number(d.slice(8))}</strong>
              </button>
            ))}
          </div>
          <h2 className="mt-5 mb-1 text-xl font-extrabold tracking-tight">{format.fullDay(day)}</h2>
          {dayIsEmpty && <p className="py-3 text-muted-foreground">{t("calendar_week.nothing")}</p>}
          {moments.map(({ id, icon: Icon, color }) => at(day, id).length > 0 && (
            <section key={id} className="mt-3">
              <h3 className="flex items-center gap-2 font-bold"><Icon className={cn("size-5", color)} aria-hidden />{t(id)}</h3>
              <ul className="divide-y">
                {at(day, id).map((intake) => (
                  <li key={intake.medicineId} className="flex items-center gap-3 py-2.5">
                    <div className="min-w-0 flex-1"><p className="font-semibold break-words">{intake.name}</p><p className="text-sm text-muted-foreground">{format.dose(intake.doseMg)}</p></div>
                    <strong className={cn("text-xl", color)}>{format.tablets(intake.tabletCount)}</strong>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </section>
    </>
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

function Actions({ calendar }: { calendar: { id: string; name: string; role: string; stockDecrement: "daily" | "pillbox" } }) {
  const { t } = useTranslation();
  const { lng } = useParams();
  const navigate = useNavigate();
  const [dialog, setDialog] = useState<"rename" | "delete" | null>(null);
  const [name, setName] = useState(calendar.name);
  const rename = useAction(mutations.updateCalendar(calendar.id));
  const remove = useAction(mutations.deleteCalendar(calendar.id));
  const close = () => setDialog(null);
  // Only what this person may do; the API refuses the rest anyway.
  const owner = calendar.role === "owner";
  const manages = owner || calendar.role === "admin";
  const edits = calendar.role !== "viewer";
  const byPillbox = calendar.stockDecrement === "pillbox";
  if (!edits && !byPillbox) return null;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    rename.mutate({ name }, { onSuccess: close });
  };
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild><Button variant="outline" size="icon" aria-label={t("calendar_week.more")}><Ellipsis /></Button></DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-48">
          {byPillbox && <DropdownMenuItem asChild><Link to="pillbox-uses"><History />{t("pillbox_history.title")}</Link></DropdownMenuItem>}
          {edits && <DropdownMenuItem asChild><Link to="missed-intakes"><Undo2 />{t("missed.title")}</Link></DropdownMenuItem>}
          {manages && <DropdownMenuSeparator />}
          {manages && <DropdownMenuItem onSelect={() => { setName(calendar.name); setDialog("rename"); }}><Pencil />{t("calendar_week.rename")}</DropdownMenuItem>}
          {owner && <DropdownMenuItem variant="destructive" onSelect={() => setDialog("delete")}><Trash2 />{t("calendar_week.delete")}</DropdownMenuItem>}
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog open={dialog === "rename"} onOpenChange={close}>
        <DialogContent aria-describedby={undefined}>
          <DialogHeader><DialogTitle>{t("calendar_week.rename")}</DialogTitle></DialogHeader>
          <form onSubmit={submit} className="flex flex-col gap-4">
            <Field label={t("calendar_list.name")} required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={close}>{t("cancel")}</Button>
              <Button disabled={rename.isPending || !name.trim()}>{t("calendar_week.save")}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <Dialog open={dialog === "delete"} onOpenChange={close}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("calendar_week.delete_title", { name: calendar.name })}</DialogTitle>
            <DialogDescription>{t("calendar_week.delete_text")}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={close}>{t("cancel")}</Button>
            <Button variant="destructive" disabled={remove.isPending} onClick={() => remove.mutate(undefined, { onSuccess: () => void navigate(`/${lng}/calendars`, { replace: true }) })}>{t("calendar_week.delete")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
