import { addDays, type Day, today } from "@meditime/client";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, Check } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { mutations, queries, useAction } from "@/lib/client";
import { useFormat } from "@/lib/format";
import { cn } from "@/lib/utils";
import { moments } from "@/shell/moments";
import { PageHeader } from "@/shell/PageHeader";
import { Failure, Skeleton } from "@/shell/states";

/** One intake that was not taken, among those of the last seven days: its tablets go back into the stock. */
export default function MissedIntake() {
  const { calendarId = "", lng } = useParams();
  const { t } = useTranslation();
  const format = useFormat();
  const now = today();
  const days = Array.from({ length: 7 }, (_, i) => addDays(now, i - 6));
  const [day, setDay] = useState(now);
  const calendar = useQuery(queries.calendar(calendarId));
  if (calendar.isError && !calendar.data) return <Failure error={calendar.error} onRetry={() => void calendar.refetch()} />;
  if (!calendar.data) return <Skeleton><MissedIntake /></Skeleton>;

  const canEdit = calendar.data.role !== "viewer";
  return (
    <>
      <PageHeader title={t("missed.title")} back={{ to: `/${lng}/calendar/${calendarId}`, label: calendar.data.name }}>
        {canEdit && <Button variant="outline" asChild><Link to="days"><CalendarDays />{t("missed.several")}</Link></Button>}
      </PageHeader>
      <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
        {days.map((d) => (
          <button key={d} type="button" aria-pressed={d === day} aria-label={format.fullDay(d)} onClick={() => setDay(d)} className={cn("rounded-lg border py-2 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50", d === day ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-accent")}>
            <span className="block text-xs">{format.weekday(d)}</span><strong className="block text-lg leading-tight">{Number(d.slice(8))}</strong>
          </button>
        ))}
      </div>
      <Intakes calendar={calendar.data} day={day} from={days[0]} />
    </>
  );
}

/** The intakes of the chosen day. They wait on their own: the days above stay usable meanwhile. */
function Intakes({ calendar, day, from }: { calendar: { id: string; role: string; stockDecrement: "daily" | "pillbox" }; day: Day; /** First of the days that can be chosen. */ from: Day }) {
  const { t } = useTranslation();
  const format = useFormat();
  const schedule = useQuery(queries.schedule(calendar.id, day));
  const medicines = useQuery(queries.medicines(calendar.id));
  const missed = useQuery(queries.missedIntakes(calendar.id, from, today()));
  const byPillbox = calendar.stockDecrement === "pillbox";
  const pillbox = useQuery({ ...queries.pillbox(calendar.id, day), enabled: byPillbox });
  const record = useAction(mutations.recordMissedIntakes(calendar.id));
  const undo = useAction(mutations.unrecordMissedIntakes(calendar.id));

  const all = [schedule, medicines, missed, ...(byPillbox ? [pillbox] : [])];
  const failed = all.find((query) => query.isError && !query.data);
  if (failed) return <Failure error={failed.error} onRetry={() => all.forEach((query) => void query.refetch())} />;
  // Drawn as for a calendar whose stock follows the days: the pillbox of the samples is not known.
  if (!schedule.data || !medicines.data || !missed.data || (byPillbox && !pillbox.data)) return <Skeleton><Intakes calendar={{ ...calendar, stockDecrement: "daily" }} day={day} from={from} /></Skeleton>;

  const canEdit = calendar.role !== "viewer";
  // Nothing left the stock that week: there is nothing to give back.
  const notPrepared = byPillbox && pillbox.data && !pillbox.data.fill;
  const intakes = schedule.data.intakes.filter((i) => i.date === day);
  return (
    <>
      {notPrepared && intakes.length > 0 && <p className="rounded-xl bg-secondary px-4 py-3.5">{t("missed.not_prepared")}</p>}
      {intakes.length === 0 && <p className="py-3 text-muted-foreground">{t("calendar_week.nothing")}</p>}
      <div className="grid items-start gap-5 lg:grid-cols-2">
        {moments.map(({ id, icon: Icon, color }) => {
          const own = intakes.filter((i) => i.timeOfDay === id);
          return own.length > 0 && (
            <section key={id} className="rounded-xl border bg-card p-5 pb-2 shadow-xs">
              <h2 className="flex items-center gap-2 text-lg font-bold"><Icon className={cn("size-5", color)} aria-hidden />{t(id)}</h2>
              <ul className="divide-y">
                {own.map((intake) => {
                  const tracked = (medicines.data.find((m) => m.id === intake.medicineId)?.boxCapacity ?? 0) > 0;
                  const on = missed.data.some((m) => m.medicineId === intake.medicineId && m.date === day && m.timeOfDay === id);
                  const asked = { medicineId: intake.medicineId, from: day, to: day, timeOfDay: id };
                  const toggle = () => on ? undo.mutate(asked) : record.mutate(asked, { onSuccess: (back) => { if (!back.tablets) toast.info(t("missed.nothing_back")); } });
                  return (
                    <li key={intake.medicineId} className="flex items-center gap-3 py-3">
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold break-words">{intake.name}</p>
                        <p className="text-sm text-muted-foreground">
                          {on ? t("missed.given_back") : [format.dose(intake.doseMg), format.quantity(intake.tabletCount, intake.form), !tracked && t("medicine_list.untracked")].filter(Boolean).join(", ")}
                        </p>
                      </div>
                      {canEdit && tracked && (!notPrepared || on) && (
                        <Button variant="secondary" aria-pressed={on} aria-label={`${t("missed.missed")} : ${intake.name}`} disabled={record.isPending || undo.isPending} onClick={toggle} className={cn(on && "bg-destructive/10 text-destructive hover:bg-destructive/20")}>
                          {on && <Check />}{t("missed.missed")}
                        </Button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
    </>
  );
}
