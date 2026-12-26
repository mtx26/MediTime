import { addDays, today } from "@meditime/client";
import { useQuery } from "@tanstack/react-query";
import { Bell, Check, LogOut, Pill, TriangleAlert, UserX, Users, X } from "lucide-react";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { mutations, queries, useAction } from "@/lib/client";
import { useFormat } from "@/lib/format";
import { Line } from "@/shell/Line";
import { PageHeader } from "@/shell/PageHeader";
import { Failure, Skeleton, Notice } from "@/shell/states";
import { useAnswer } from "./invitations";
import { useLowStock, useRefill } from "./stock";

const kinds = {
  invitation_accepted: { icon: Check, tone: "good", text: "notice.accepted" },
  invitation_declined: { icon: X, tone: "info", text: "notice.declined" },
  member_left: { icon: LogOut, tone: "info", text: "notice.left" },
  member_removed: { icon: UserX, tone: "warning", text: "notice.removed" },
  pillbox_filled: { icon: Pill, tone: "info", text: "notice.filled" },
} as const;

/** What waits for the person first, as it is now; then what happened. */
export default function Notifications() {
  const { lng } = useParams();
  const { t } = useTranslation();
  const format = useFormat();
  const calendars = useQuery(queries.calendars());
  const notifications = useQuery(queries.notifications());
  const invitations = useQuery(queries.invitations());
  const { mutate: readAll } = useAction(mutations.readAllNotifications());
  const remove = useAction(mutations.deleteNotification());
  const unread = notifications.data?.some((n) => !n.readAt) ?? false;
  useEffect(() => { if (unread) readAll(); }, [unread, readAll]);

  const all = [calendars, notifications, invitations];
  const failed = all.find((query) => query.isError && !query.data);
  if (failed) return <Failure error={failed.error} onRetry={() => all.forEach((query) => void query.refetch())} />;
  if (!calendars.data || !notifications.data || !invitations.data) return <Skeleton><Notifications /></Skeleton>;

  // Low stocks and invitations are shown above from their present state, not from when they were told.
  const info = notifications.data.flatMap((n) => (n.type in kinds ? [{ ...n, ...kinds[n.type as keyof typeof kinds], data: n.data as { calendarName?: string | null; actorName?: string | null } }] : []));
  const when = (at: string) => {
    const day = today(new Date(at));
    return day === today() ? t("calendar_week.today") : day > addDays(today(), -7) ? format.longWeekday(day) : format.shortDay(day);
  };
  return (
    <div className="group flex flex-col gap-5">
      <PageHeader title={t("notice.title")} />
      {/* Each calendar adds its own lines: the card shows as soon as there is one. */}
      <section className="hidden rounded-xl border bg-card p-5 pb-2 shadow-xs has-[li]:block">
        <h2 className="text-lg font-bold">{t("notice.todo")}</h2>
        <ul className="divide-y">
          {calendars.data.map((calendar) => <ToBuy key={calendar.id} calendar={calendar} />)}
          {invitations.data.map((invitation) => <Invited key={invitation.id} invitation={invitation} />)}
        </ul>
      </section>
      {info.length > 0 && (
        <section className="rounded-xl border bg-card p-5 pb-2 shadow-xs">
          <h2 className="text-lg font-bold">{t("notice.info")}</h2>
          <ul className="divide-y">
            {info.map(({ id, icon, tone, text, type, data, calendarId, createdAt }) => {
              const title = t(text, { name: data.actorName || t("calendar_list.someone") });
              const open = calendarId && type !== "member_removed" && calendars.data.some((c) => c.id === calendarId);
              return (
                <Line key={id} icon={icon} tone={tone} title={open ? <Link className="hover:underline" to={`/${lng}/calendar/${calendarId}`}>{title}</Link> : title} text={<>{data.calendarName}<span className="sm:hidden">{data.calendarName && ", "}{when(createdAt)}</span></>}>
                  <span className="text-sm text-muted-foreground max-sm:hidden">{when(createdAt)}</span>
                  <Button variant="ghost" size="icon" className="text-muted-foreground" aria-label={`${t("notice.delete")} : ${title}`} disabled={remove.isPending} onClick={() => remove.mutate(id)}><X /></Button>
                </Line>
              );
            })}
          </ul>
        </section>
      )}
      <div className="group-has-[li]:hidden"><Notice icon={Bell} title={t("notice.empty_title")}>{t("notice.empty_text")}</Notice></div>
    </div>
  );
}

function ToBuy({ calendar }: { calendar: { id: string; name: string; role: string; stockDecrement: "daily" | "pillbox" } }) {
  const { t } = useTranslation();
  const format = useFormat();
  const low = useLowStock(calendar);
  const { refill, busy } = useRefill(calendar.id);
  return low.map((medicine) => (
    <Line
      key={medicine.id} icon={TriangleAlert} tone="warning" wrap
      title={t("notice.buy", { name: medicine.name })}
      text={medicine.until < today() ? t(medicine.stock > 0 ? "notice.stock_left" : "notice.empty_stock", { calendar: calendar.name, tablets: format.amount(medicine.stock, medicine.form) }) : t("notice.enough", { calendar: calendar.name, date: format.day(medicine.until) })}
    >
      {calendar.role !== "viewer" && <Button variant="secondary" disabled={busy} onClick={() => refill(medicine)}>{t("medicine_list.refill")}</Button>}
    </Line>
  ));
}

function Invited({ invitation }: { invitation: { id: string; role: string; calendarName: string; invitedBy: string | null } }) {
  const { t } = useTranslation();
  const { accept, decline, busy } = useAnswer(invitation.id);
  return (
    <Line icon={Users} wrap title={t("invitation.title", { name: invitation.invitedBy || t("calendar_list.someone") })} text={t(invitation.role === "viewer" ? "invitation.view" : "invitation.edit", { calendar: invitation.calendarName })}>
      <Button variant="outline" disabled={busy} onClick={() => decline()}>{t("calendar_list.decline")}</Button>
      <Button disabled={busy} onClick={() => accept()}>{t("calendar_list.accept")}</Button>
    </Line>
  );
}
