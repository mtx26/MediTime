import { useQuery } from "@tanstack/react-query";
import { type Href, Redirect, useLocalSearchParams, useRouter } from "expo-router";
import { Trash2 } from "lucide-react-native";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { mutations, queries, useAction } from "../client";
import { Button } from "../ui/Button";
import { Mark } from "../ui/controls";
import { Group, Label, Note, Row, Value } from "../ui/Group";
import { Screen } from "../ui/Screen";
import { Failure, Loading } from "../ui/states";
import { RenameCalendar, useDeleteCalendar } from "./CalendarActions";

export default function CalendarSettings() {
  const { calendarId } = useLocalSearchParams<{ calendarId: string }>();
  const { t } = useTranslation();
  const calendar = useQuery(queries.calendar(calendarId));
  if (calendar.isError && !calendar.data) return <Screen center leave="back" tabs><Failure error={calendar.error} onRetry={() => void calendar.refetch()} /></Screen>;
  if (!calendar.data) return <Screen title={t("preferences.title")} over=" " leave="back" tabs><Loading cards={2} /></Screen>;
  if (calendar.data.role !== "owner" && calendar.data.role !== "admin") return <Redirect href={`/calendar/${calendarId}`} />;
  return <Settings calendar={calendar.data} />;
}

function Settings({ calendar }: { calendar: { id: string; name: string; role: string; stockDecrement: "daily" | "pillbox" } }) {
  const { t } = useTranslation();
  const router = useRouter();
  const [renaming, setRenaming] = useState(false);
  const update = useAction(mutations.updateCalendar(calendar.id));
  const remove = useDeleteCalendar(calendar);
  const { data: members } = useQuery(queries.members(calendar.id));
  // Shown at once; an answer that refuses puts the previous choice back.
  const chosen = (update.isPending && update.variables.stockDecrement) || calendar.stockDecrement;
  return (
    <Screen title={t("preferences.title")} over={calendar.name} leave="back" tabs>
      <Group>
        <Row title={t("medicine_form.name")} right={<Value>{calendar.name}</Value>} onPress={() => setRenaming(true)} />
        <Row title={t("sharing.title")} right={<Value>{members && t("calendar_menu.people", { count: members.length })}</Value>} onPress={() => router.push(`/calendar/${calendar.id}/share` as Href)} />
      </Group>
      <Label>{t("calendar_settings_page.stock")}</Label>
      <Group>
        {(["pillbox", "daily"] as const).map((id) => (
          <Row key={id} title={t(`calendar_settings_page.${id}`)} text={t(`calendar_settings_page.${id}_text`)} height={64} selected={chosen === id} right={<Mark on={chosen === id} />} onPress={() => { if (id !== chosen) update.mutate({ stockDecrement: id }); }} />
        ))}
      </Group>
      {calendar.role === "owner" && <>
        <Button kind="danger" icon={Trash2} onPress={remove}>{t("calendar_settings_page.delete")}</Button>
        <Note>{t("calendar_settings_page.delete_text")}</Note>
      </>}
      <RenameCalendar calendar={calendar} visible={renaming} onClose={() => setRenaming(false)} />
    </Screen>
  );
}
