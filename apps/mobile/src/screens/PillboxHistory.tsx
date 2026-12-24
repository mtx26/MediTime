import { addDays, today, weekDays } from "@meditime/client";
import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Check, Pill } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import { mutations, queries, useAction } from "../client";
import { useFormat } from "../i18n";
import { Button } from "../ui/Button";
import { Group, Label, Note, Row, Tile } from "../ui/Group";
import { Screen } from "../ui/Screen";
import { Failure, Loading } from "../ui/states";
import { toast } from "../ui/Toasts";

export default function PillboxHistory() {
  const { calendarId } = useLocalSearchParams<{ calendarId: string }>();
  const { t } = useTranslation();
  const format = useFormat();
  const router = useRouter();
  const calendar = useQuery(queries.calendar(calendarId));
  const history = useQuery(queries.pillboxHistory(calendarId));
  const restore = useAction(mutations.restorePillbox(calendarId));
  const retry = () => { void calendar.refetch(); void history.refetch(); };
  const failed = [calendar, history].find((query) => query.isError && !query.data);
  if (failed) return <Screen center leave="back" tabs><Failure error={failed.error} onRetry={retry} /></Screen>;
  if (!calendar.data || !history.data) return <Screen title={t("pillbox_history.title")} over={calendar.data?.name ?? " "} leave="back" tabs><Loading cards={2} /></Screen>;

  const canEdit = calendar.data.role !== "viewer";
  const monday = weekDays(today())[0];
  // This week and the next one are the only ones still worth preparing.
  const toFill = calendar.data.stockDecrement === "pillbox" ? [monday, addDays(monday, 7)].filter((week) => !history.data.some((fill) => fill.weekStart === week)) : [];
  const undo = (id: string) => void restore.mutateAsync(id).then(() => toast(t("pillbox_history.undone")), () => undefined);
  const range = (week: string) => format.weekRange(week, addDays(week, 6));
  return (
    <Screen title={t("pillbox_history.title")} over={calendar.data.name} leave="back" tabs onRefresh={retry}>
      {toFill.length > 0 && (
        <Group>
          {toFill.map((week) => (
            <Row key={week} height={68} title={range(week)} text={t("pillbox_history.not_filled")} left={<Tile icon={Pill} />} right={canEdit && <Button small label={`${t("pillbox.fill")} : ${range(week)}`} style={fit} onPress={() => router.push(`/calendar/${calendarId}/pillbox?week=${week}`)}>{t("pillbox_history.fill")}</Button>} />
          ))}
        </Group>
      )}
      {history.data.length > 0 && <>
        <Label>{t("pillbox_history.done")}</Label>
        <Group>
          {history.data.map((fill) => {
            const date = format.day(today(new Date(fill.preparedAt)));
            return (
              <Row
                key={fill.id}
                height={68}
                title={range(fill.weekStart)}
                text={fill.preparedByName ? t("pillbox_history.filled_by", { date, name: fill.preparedByName }) : t("pillbox_history.filled", { date })}
                left={<Tile icon={Check} tone="good" />}
                right={fill.weekStart >= monday && canEdit && <Button kind="soft" small disabled={restore.isPending} label={`${t("cancel")} : ${range(fill.weekStart)}`} style={fit} onPress={() => undo(fill.id)}>{t("cancel")}</Button>}
              />
            );
          })}
        </Group>
        <Note>{t("pillbox_history.hint")}</Note>
      </>}
    </Screen>
  );
}
const fit = { alignSelf: "center" } as const;
