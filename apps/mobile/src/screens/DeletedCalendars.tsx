import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { mutations, queries, useAction } from "../client";
import { Trash } from "./Trash";

export default function DeletedCalendars() {
  const { t } = useTranslation();
  const trash = useQuery(queries.calendars({ trash: true }));
  const restore = useAction(mutations.restoreCalendar());
  return <Trash title={t("calendar_list.deleted")} none={t("calendar_list.deleted_none")} query={trash} busy={restore.isPending} onRestore={(id) => restore.mutate(id)} />;
}
