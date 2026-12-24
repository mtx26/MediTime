import { addDays, today, weekDays } from "@meditime/client";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, Check, ChevronRight, Pill, Plus, TriangleAlert, Users } from "lucide-react";
import { Trans, useTranslation } from "react-i18next";
import { Link, useParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { mutations, queries, useAction } from "@/lib/client";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/shell/Shell";
import { Failure, Loading, Notice } from "@/shell/states";
import { Tour } from "@/shell/Tour";
import { Trash } from "@/shell/Trash";
import { useAnswer } from "./invitations";
import { useLowStock, useLowStockText } from "./stock";

export default function CalendarList() {
  const { t } = useTranslation();
  const { lng } = useParams();
  const calendars = useQuery(queries.calendars());
  const add = <Button asChild><Link to={`/${lng}/add-calendar`}><Plus />{t("calendar_list.new")}</Link></Button>;
  if (calendars.isPending) return <Loading />;
  if (!calendars.data) return <Failure error={calendars.error} onRetry={() => void calendars.refetch()} />;
  return (
    <>
      <PageHeader title={t("calendar_list.title")}>{calendars.data.length > 0 && add}</PageHeader>
      <Invitations />
      {calendars.data.length === 0
        ? <Notice icon={CalendarDays} title={t("calendar_list.empty_title")} actions={add}>{t("calendar_list.empty_text")}</Notice>
        : <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{calendars.data.map((calendar) => <li key={calendar.id}><Card calendar={calendar} /></li>)}</ul>}
      <Deleted />
      {calendars.data.length > 0 && <Tour page="list" next={`/${lng}/calendar/${calendars.data[0].id}`} />}
    </>
  );
}

type Calendar = { id: string; name: string; role: string; stockDecrement: "daily" | "pillbox" };

function Card({ calendar }: { calendar: Calendar }) {
  const { t } = useTranslation();
  const { lng } = useParams();
  const day = today();
  const { data } = useQuery(queries.schedule(calendar.id, day));
  const low = useLowStock(calendar);
  const lowText = useLowStockText();
  const toFill = useWeekToFill(calendar);
  return (
    <div data-tour="card" className="relative flex h-full min-h-36 flex-col gap-2 rounded-xl border bg-card p-5 shadow-xs transition-colors hover:border-primary">
      <div className="flex items-center gap-2">
        <h2 className="min-w-0 flex-1 text-xl font-bold tracking-tight break-words"><Link to={`/${lng}/calendar/${calendar.id}`} className="outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-[3px] focus-visible:after:ring-ring/50">{calendar.name}</Link></h2>
        <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold text-muted-foreground">{t(calendar.role === "owner" ? "calendar_list.owner" : "calendar_list.shared")}</span>
        <ChevronRight className="size-4.5 shrink-0 text-muted-foreground" aria-hidden />
      </div>
      <p className="min-h-6 text-muted-foreground">{data && todaySummary(t, data.intakes.filter((intake) => intake.date === day).map((intake) => intake.timeOfDay))}</p>
      {low.length > 0 && (
        <p className="mt-auto flex items-center gap-1.5 self-start rounded-full bg-warning px-2.5 py-1 text-xs font-semibold text-warning-foreground">
          <TriangleAlert className="size-3.5 shrink-0" aria-hidden />{lowText(low)}
        </p>
      )}
      {toFill && <Button variant="secondary" asChild className={cn("relative z-10 w-full", low.length === 0 && "mt-auto")}><Link to={`/${lng}/calendar/${calendar.id}/pillbox?week=${toFill}`}><Pill />{t("pillbox.fill")}</Link></Button>}
    </div>
  );
}

/** The pillbox waiting to be prepared: this week's, or on Sunday the next one. */
function useWeekToFill(calendar: Calendar) {
  const week = weekDays(today());
  const enabled = calendar.stockDecrement === "pillbox" && calendar.role !== "viewer";
  const next = addDays(week[0], 7);
  const current = useQuery({ ...queries.pillbox(calendar.id, today()), enabled });
  const following = useQuery({ ...queries.pillbox(calendar.id, next), enabled: enabled && today() === week[6] });
  const waiting = (data: typeof current.data) => data && !data.fill && data.medicines.length > 0;
  return waiting(current.data) ? week[0] : waiting(following.data) ? next : null;
}

/** `4 prises aujourd'hui, dont 2 ce matin`: the total, then the first moment of the day. */
function todaySummary(t: ReturnType<typeof useTranslation>["t"], times: ("morning" | "noon" | "evening")[]) {
  if (times.length === 0) return t("calendar_list.today_none");
  const first = times.filter((time) => time === times[0]).length;
  const when = t(`calendar_list.when_${times[0]}`);
  return first === times.length
    ? t("calendar_list.today_at_once", { count: times.length, when })
    : t("calendar_list.today_including", { count: times.length, first, when });
}

function Invitations() {
  const { data = [] } = useQuery(queries.invitations());
  return data.map((invitation) => <Invited key={invitation.id} invitation={invitation} />);
}

function Invited({ invitation }: { invitation: { id: string; role: string; calendarName: string; invitedBy: string | null } }) {
  const { t } = useTranslation();
  const { accept, decline, busy } = useAnswer(invitation.id);
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-primary/25 bg-secondary p-4">
      <Users className="size-5 text-secondary-foreground" aria-hidden />
      <p className="min-w-52 flex-1">
        <Trans
          i18nKey={`calendar_list.invited_${invitation.role === "viewer" ? "view" : "edit"}`}
          // As elements, not as values: Trans would read markup in names written by someone else.
          components={{ name: <strong>{invitation.invitedBy || t("calendar_list.someone")}</strong>, calendar: <span>{invitation.calendarName}</span> }}
        />
      </p>
      <Button variant="outline" disabled={busy} onClick={() => decline()}>{t("calendar_list.decline")}</Button>
      <Button disabled={busy} onClick={() => accept()}><Check />{t("calendar_list.accept")}</Button>
    </div>
  );
}

/** Calendars in the trash: a line at the bottom, only when there are some. */
function Deleted() {
  const { t } = useTranslation();
  const { data = [] } = useQuery(queries.calendars({ trash: true }));
  const restore = useAction(mutations.restoreCalendar());
  return <Trash title={t("calendar_list.deleted")} items={data} busy={restore.isPending} onRestore={(id) => restore.mutate(id)} />;
}
