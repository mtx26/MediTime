import { useQuery } from "@tanstack/react-query";
import { CalendarPlus, Copy, Unlink } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { auth, mutations, queries, useAction } from "@/lib/client";
import { useCopy } from "@/lib/copy";
import { useFormat } from "@/lib/format";
import { Confirm } from "@/shell/Confirm";
import { PageHeader } from "@/shell/Shell";
import { Failure, Loading } from "@/shell/states";

/** The days to buy medicines again, in the person's own agenda. */
export default function Agenda() {
  const { calendarId = "", lng } = useParams();
  const { t } = useTranslation();
  const format = useFormat();
  const copy = useCopy();
  const [stopping, setStopping] = useState(false);
  const { data: session } = auth.useSession();
  const calendar = useQuery(queries.calendar(calendarId));
  const dates = useQuery(queries.agenda(calendarId));
  const links = useQuery(queries.links(calendarId));
  const create = useAction(mutations.createLink(calendarId));
  const remove = useAction(mutations.deleteLink(calendarId));
  const all = [calendar, dates, links];
  const failed = all.find((query) => query.isError && !query.data);
  if (failed) return <Failure error={failed.error} onRetry={() => all.forEach((query) => void query.refetch())} />;
  if (!calendar.data || !dates.data || !links.data) return <Loading />;

  const link = links.data.find((l) => l.kind === "ics" && l.token && l.createdBy === session?.user.id);
  const feed = link && `${new URL(import.meta.env.VITE_API_URL || "/", location.origin).origin}/api/public/ics/${lng}/${link.token}.ics`;
  const subscribe = feed?.replace(/^https?:/, "webcal:") ?? "";
  const agendas = [
    { name: "Google", href: `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(subscribe)}` },
    { name: "Apple", href: subscribe },
    { name: "Outlook", href: `https://outlook.live.com/calendar/0/addfromweb?url=${encodeURIComponent(feed ?? "")}&name=${encodeURIComponent(calendar.data.name)}` },
  ];
  return (
    <>
      <PageHeader title={t("agenda.title")} back={{ to: `/${lng}/calendar/${calendarId}`, label: calendar.data.name }} />
      <div className="grid items-start gap-5 *:min-w-0 lg:grid-cols-[1.45fr_1fr]">
        <section className="flex flex-col gap-3 rounded-xl border bg-card p-5 shadow-xs lg:order-1">
          <h2 className="text-lg font-bold">{t("agenda.heading")}</h2>
          <p className="leading-relaxed text-muted-foreground">{t("agenda.text")}</p>
          {!feed ? <Button size="lg" disabled={create.isPending} onClick={() => create.mutate({ kind: "ics" })}><CalendarPlus />{t("agenda.add")}</Button> : (
            <>
              <p className="font-semibold">{t("agenda.which")}</p>
              <div className="grid grid-cols-3 gap-2">
                {agendas.map(({ name, href }) => <Button key={name} size="lg" className="px-2" asChild><a href={href} {...(href.startsWith("https") && { target: "_blank", rel: "noreferrer" })}>{name}</a></Button>)}
              </div>
              <div className="flex flex-wrap justify-center gap-1">
                <Button variant="ghost" onClick={() => copy(feed, t("sharing.copied"))}><Copy />{t("sharing.copy_link")}</Button>
                <Button variant="ghost" className="text-muted-foreground" onClick={() => setStopping(true)}><Unlink />{t("agenda.stop")}</Button>
              </div>
            </>
          )}
        </section>
        <section className="rounded-xl border bg-card p-5 pb-2 shadow-xs">
          <h2 className="text-lg font-bold">{t("agenda.you_see")}</h2>
          {dates.data.length === 0 && <p className="pt-2 pb-3 text-muted-foreground">{t("agenda.nothing")}</p>}
          <ul className="divide-y">
            {dates.data.slice(0, 8).map(({ medicineId, name, doseMg, date }) => (
              <li key={`${medicineId} ${date}`} className="flex items-center gap-3.5 py-3">
                <time dateTime={date} aria-label={format.day(date)} className="grid w-13 shrink-0 rounded-xl bg-secondary py-1.5 text-center leading-tight text-secondary-foreground">
                  <span className="text-xs font-semibold">{format.shortMonth(date)}</span><strong className="text-lg leading-tight">{Number(date.slice(8))}</strong>
                </time>
                <div className="min-w-0"><p className="font-bold break-words">{name}</p><p className="text-sm text-muted-foreground">{format.dose(doseMg)}</p></div>
              </li>
            ))}
          </ul>
        </section>
      </div>
      {stopping && link && <Confirm title={t("agenda.stop_title")} action={t("agenda.stop")} busy={remove.isPending} onClose={() => setStopping(false)} onConfirm={() => remove.mutate(link.id, { onSuccess: () => setStopping(false) })}>{t("agenda.stop_text")}</Confirm>}
    </>
  );
}
