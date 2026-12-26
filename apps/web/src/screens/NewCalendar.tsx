import { type FormEvent, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { mutations, useAction } from "@/lib/client";
import { Field } from "@/shell/Field";
import { PageHeader } from "@/shell/PageHeader";

export default function NewCalendar() {
  const { t } = useTranslation();
  const { lng } = useParams();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const create = useAction(mutations.createCalendar());
  const submit = (event: FormEvent) => {
    event.preventDefault();
    create.mutate({ name }, { onSuccess: ({ id }) => void navigate(`/${lng}/calendar/${id}`, { replace: true }) });
  };
  return (
    <>
      <PageHeader title={t("calendar_list.new")} back={{ to: `/${lng}/calendars`, label: t("calendar_list.title") }} />
      <form onSubmit={submit} className="flex max-w-xl flex-col gap-4 rounded-xl border bg-card p-5 shadow-xs">
        <Field label={t("calendar_list.name")} placeholder={t("calendar_list.name_example")} required maxLength={100} autoFocus value={name} onChange={(e) => setName(e.target.value)} />
        <Button className="self-start" disabled={create.isPending || !name.trim()}>{t("calendar_list.create")}</Button>
      </form>
    </>
  );
}
