import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";
import { mutations, queries, useAction } from "../client";
import { Trash } from "./Trash";

export default function DeletedMedicines() {
  const { calendarId } = useLocalSearchParams<{ calendarId: string }>();
  const { t } = useTranslation();
  const { data: calendar } = useQuery(queries.calendar(calendarId));
  const trash = useQuery(queries.medicines(calendarId, { trash: true }));
  const restore = useAction(mutations.restoreMedicine(calendarId));
  return <Trash title={t("medicine_list.deleted")} over={calendar?.name ?? " "} none={t("medicine_list.deleted_none")} query={trash} busy={restore.isPending} onRestore={(id) => restore.mutate(id)} />;
}
