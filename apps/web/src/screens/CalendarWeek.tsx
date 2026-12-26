import { weekDays } from "@meditime/client";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { CalendarPlus, ChevronRight, ClipboardList, Ellipsis, History, Pencil, Pill, Printer, Settings, Trash2, TriangleAlert, Undo2, Users } from "lucide-react";
import { type FormEvent, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { mutations, queries, useAction } from "@/lib/client";
import { useFormat } from "@/lib/format";
import { Field } from "@/shell/Field";
import { PageHeader } from "@/shell/PageHeader";
import { Tour } from "@/shell/Tour";
import { Failure, Skeleton } from "@/shell/states";
import { DeleteCalendar } from "./CalendarSettings";
import { NoMedicines } from "./NoMedicines";
import { PrintMedicines } from "./PrintMedicines";
import { useLowStock } from "./stock";
import { useShownDay, WeekView } from "./WeekView";

/** A calendar is its week, and nothing else. */
export default function CalendarWeek() {
  const { calendarId = "", lng } = useParams();
  const { t } = useTranslation();
  const { day, show } = useShownDay();
  const days = weekDays(day);

  const calendar = useQuery(queries.calendar(calendarId));
  // One entry per week in the cache; the previous week gives its shape to the skeleton of the next.
  const schedule = useQuery({ ...queries.schedule(calendarId, days[0]), placeholderData: keepPreviousData });
  const byPillbox = calendar.data?.stockDecrement === "pillbox";
  const pillbox = useQuery({ ...queries.pillbox(calendarId, days[0]), enabled: byPillbox });
  const low = useLowStock(calendar.data);
  const format = useFormat();
  // Shared with the stock: already asked for. A calendar without medicines starts by adding some.
  const medicines = useQuery(queries.medicines(calendarId));
  const empty = medicines.data?.length === 0;

  const failed = [calendar, schedule].find((query) => query.isError && !query.data);
  if (failed) return <Failure error={failed.error} onRetry={() => { void calendar.refetch(); void schedule.refetch(); }} />;
  if (!calendar.data || !schedule.data) return <Skeleton><CalendarWeek /></Skeleton>;

  return (
    <>
      <PageHeader title={calendar.data.name} back={{ to: `/${lng}/calendars`, label: t("calendar_list.title") }} menu={<Actions calendar={calendar.data} />}>
        <Button variant="outline" asChild data-tour="pillbox"><Link to={`pillbox?week=${days[0]}`}><Pill />{t(calendar.data.role === "viewer" || pillbox.data?.fill ? "pillbox.see" : "pillbox.fill")}</Link></Button>
        <Button variant="outline" asChild data-tour="boxes"><Link to="boxes"><ClipboardList />{t("medicine_list.title")}</Link></Button>
        <Button variant="outline" asChild data-tour="share"><Link to="share"><Users />{t("sharing.title")}</Link></Button>
      </PageHeader>
      {low.length > 0 && (
        <Link to="stock-alerts" className="flex items-center gap-2.5 rounded-xl bg-warning px-4 py-3.5 text-sm font-semibold text-warning-foreground hover:opacity-90">
          <TriangleAlert className="size-4.5 shrink-0" aria-hidden /><span className="flex-1">{format.lowStock(low)}</span><ChevronRight className="size-4.5 shrink-0" aria-hidden />
        </Link>
      )}
      {empty
        ? <NoMedicines canEdit={calendar.data.role !== "viewer"} boxes="boxes" />
        : <WeekView intakes={schedule.data.intakes} loading={schedule.isPlaceholderData} day={day} onShow={show} />}
      <Tour page="calendar" routes={{ boxes: `/${lng}/calendar/${calendarId}/boxes` }} />
    </>
  );
}

function Actions({ calendar }: { calendar: { id: string; name: string; role: string; stockDecrement: "daily" | "pillbox" } }) {
  const { t } = useTranslation();
  const [dialog, setDialog] = useState<"rename" | "delete" | "print" | null>(null);
  const [name, setName] = useState(calendar.name);
  const rename = useAction(mutations.updateCalendar(calendar.id));
  const close = () => setDialog(null);
  // Only what this person may do; the API refuses the rest anyway.
  const owner = calendar.role === "owner";
  const manages = owner || calendar.role === "admin";
  const edits = calendar.role !== "viewer";
  const byPillbox = calendar.stockDecrement === "pillbox";
  const submit = (event: FormEvent) => {
    event.preventDefault();
    rename.mutate({ name }, { onSuccess: close });
  };
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild><Button variant="outline" size="icon" data-tour="more" aria-label={t("calendar_week.more")}><Ellipsis /></Button></DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-48">
          {byPillbox && <DropdownMenuItem asChild><Link to="pillbox-uses"><History />{t("pillbox_history.title")}</Link></DropdownMenuItem>}
          {edits && <DropdownMenuItem asChild><Link to="missed-intakes"><Undo2 />{t("missed.title")}</Link></DropdownMenuItem>}
          <DropdownMenuItem onSelect={() => setDialog("print")}><Printer />{t("print.title")}</DropdownMenuItem>
          <DropdownMenuItem asChild><Link to="agenda"><CalendarPlus />{t("agenda.menu")}</Link></DropdownMenuItem>
          {manages && <DropdownMenuSeparator />}
          {manages && <DropdownMenuItem onSelect={() => { setName(calendar.name); setDialog("rename"); }}><Pencil />{t("calendar_week.rename")}</DropdownMenuItem>}
          {manages && <DropdownMenuItem asChild><Link to="settings"><Settings />{t("preferences.title")}</Link></DropdownMenuItem>}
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
      {dialog === "delete" && <DeleteCalendar calendar={calendar} onClose={close} />}
      {dialog === "print" && <PrintMedicines calendar={calendar} onClose={close} />}
    </>
  );
}
