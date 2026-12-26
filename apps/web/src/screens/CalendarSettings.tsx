import { useQuery } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { type FormEvent, useState } from "react";
import { useTranslation } from "react-i18next";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { mutations, queries, useAction } from "@/lib/client";
import { Confirm } from "@/shell/Confirm";
import { Radios } from "@/shell/controls";
import { Panel } from "@/shell/Panel";
import { PageHeader } from "@/shell/PageHeader";
import { Failure, Skeleton } from "@/shell/states";

export default function CalendarSettings() {
  const { calendarId = "", lng } = useParams();
  const { t } = useTranslation();
  const calendar = useQuery(queries.calendar(calendarId));
  const update = useAction(mutations.updateCalendar(calendarId));
  const [deleting, setDeleting] = useState(false);
  if (calendar.isError && !calendar.data) return <Failure error={calendar.error} onRetry={() => void calendar.refetch()} />;
  if (!calendar.data) return <Skeleton><CalendarSettings /></Skeleton>;
  const { name, role, stockDecrement } = calendar.data;
  if (role !== "owner" && role !== "admin") return <Navigate to={`/${lng}/calendar/${calendarId}`} replace />;
  const saved = { onSuccess: () => toast.success(t("preferences.saved")) };
  return (
    <>
      <PageHeader title={t("calendar_settings_page.title")} back={{ to: `/${lng}/calendar/${calendarId}`, label: name }} />
      <Rename key={name} name={name} busy={update.isPending} onSave={(next) => update.mutate({ name: next }, saved)} />
      <Panel title={t("calendar_settings_page.stock")}>
        <div className="-my-2">
          <Radios
            name="stock" label={t("calendar_settings_page.stock")} value={(update.isPending && update.variables.stockDecrement) || stockDecrement} onChange={(id) => update.mutate({ stockDecrement: id }, saved)}
            options={(["pillbox", "daily"] as const).map((id) => ({ id, title: t(`calendar_settings_page.${id}`), text: t(`calendar_settings_page.${id}_text`) }))}
          />
        </div>
      </Panel>
      {role === "owner" && (
        <Panel title={t("calendar_settings_page.delete")} text={t("calendar_settings_page.delete_text")} side={<Button variant="outline" className="text-destructive hover:text-destructive" onClick={() => setDeleting(true)}><Trash2 />{t("calendar_week.delete")}</Button>} />
      )}
      {deleting && <DeleteCalendar calendar={calendar.data} onClose={() => setDeleting(false)} />}
    </>
  );
}

function Rename({ name, busy, onSave }: { name: string; busy: boolean; onSave: (name: string) => void }) {
  const { t } = useTranslation();
  const [text, setText] = useState(name);
  const submit = (event: FormEvent) => { event.preventDefault(); onSave(text.trim()); };
  return (
    <Panel title={t("calendar_list.name")} text={t("calendar_settings_page.name_text")}>
      <form onSubmit={submit} className="flex flex-wrap items-end gap-2.5">
        <Input className="h-11 flex-1 basis-56" aria-label={t("calendar_list.name")} required maxLength={100} value={text} onChange={(event) => setText(event.target.value)} />
        <Button className="h-11" disabled={busy || !text.trim() || text.trim() === name}>{t("calendar_week.rename")}</Button>
      </form>
    </Panel>
  );
}

export function DeleteCalendar({ calendar, onClose }: { calendar: { id: string; name: string }; onClose: () => void }) {
  const { t } = useTranslation();
  const { lng } = useParams();
  const navigate = useNavigate();
  const remove = useAction(mutations.deleteCalendar(calendar.id));
  return (
    <Confirm title={t("calendar_week.delete_title", { name: calendar.name })} action={t("calendar_week.delete")} busy={remove.isPending} onClose={onClose} onConfirm={() => remove.mutate(undefined, { onSuccess: () => void navigate(`/${lng}/calendars`, { replace: true }) })}>
      {t("calendar_week.delete_text")}
    </Confirm>
  );
}
