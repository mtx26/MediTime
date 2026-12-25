import { agendaUrls } from "@meditime/client";
import { useQuery } from "@tanstack/react-query";
import * as Linking from "expo-linking";
import { useLocalSearchParams } from "expo-router";
import { CalendarPlus, Copy } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import { auth, baseUrl, mutations, queries, useAction } from "../client";
import { useCopy } from "../copy";
import { useFormat } from "../i18n";
import { isIos, useColors } from "../theme";
import { Button } from "../ui/Button";
import { confirm } from "../ui/confirm";
import { Card, Group, Label, Row } from "../ui/Group";
import { Screen } from "../ui/Screen";
import { Failure, Loading } from "../ui/states";
import { Text } from "../ui/Text";
import { toast } from "../ui/Toasts";

/** The days to buy medicines again, in the person's own agenda. */
export default function Agenda() {
  const { calendarId } = useLocalSearchParams<{ calendarId: string }>();
  const { t, i18n } = useTranslation();
  const format = useFormat();
  const copy = useCopy();
  const { data: session } = auth.useSession();
  const calendar = useQuery(queries.calendar(calendarId));
  const dates = useQuery(queries.agenda(calendarId));
  const links = useQuery(queries.links(calendarId));
  const create = useAction(mutations.createLink(calendarId));
  const remove = useAction(mutations.deleteLink(calendarId));
  const all = [calendar, dates, links];
  const retry = () => all.forEach((query) => void query.refetch());
  const failed = all.find((query) => query.isError && !query.data);
  if (failed) return <Screen center leave="back" tabs><Failure error={failed.error} onRetry={retry} /></Screen>;
  if (!calendar.data || !dates.data || !links.data) return <Screen title={t("agenda.title")} over={calendar.data?.name ?? " "} leave="back" tabs><Loading cards={2} /></Screen>;

  const { name } = calendar.data;
  const link = links.data.find((l) => l.kind === "ics" && l.token && l.createdBy === session?.user.id);
  /** The address is made the first time it is asked for. */
  const withUrls = async (act: (urls: ReturnType<typeof agendaUrls>) => void | Promise<unknown>) => {
    try {
      const token = link?.token ?? (await create.mutateAsync({ kind: "ics" })).token;
      if (token) await act(agendaUrls(new URL(baseUrl).origin, i18n.language, token, name));
    } catch { /* Already told by useAction. */ }
  };
  // An iPhone subscribes by itself. Android has nothing for these addresses, except the page of Google.
  const add = () => withUrls(({ apple, google }) => Linking.openURL(apple).catch(() => Linking.openURL(google)).catch(() => toast(t("errors.internal_error"))));
  const stop = () => confirm({ title: t("agenda.stop_title"), text: t("agenda.stop_text"), yes: t("agenda.stop"), no: t("cancel"), onYes: () => remove.mutate(link!.id) });
  return (
    <Screen title={t("agenda.title")} over={name} leave="back" tabs onRefresh={retry}>
      <Text size={16} muted style={styles.intro}>{t("agenda.text")}</Text>
      <Label>{t("agenda.you_see")}</Label>
      {dates.data.length === 0 ? <Card><Text size={16} muted>{t("agenda.nothing")}</Text></Card> : (
        <Group>{dates.data.slice(0, 4).map(({ medicineId, name: medicine, doseMg, date }) => <Row key={`${medicineId} ${date}`} height={64} title={medicine} text={format.dose(doseMg)} left={<DateTile date={date} />} />)}</Group>
      )}
      <Button icon={CalendarPlus} busy={create.isPending} onPress={() => void add()}>{t("agenda.add")}</Button>
      <Button kind="text" small icon={Copy} disabled={create.isPending} onPress={() => void withUrls(({ feed }) => copy(feed))}>{t("sharing.copy_link")}</Button>
      {link && <Button kind="text" small disabled={remove.isPending} onPress={stop}>{t("agenda.stop")}</Button>}
    </Screen>
  );
}

function DateTile({ date }: { date: string }) {
  const format = useFormat();
  const { background, text } = useColors().soft;
  return (
    <View accessible accessibilityLabel={format.day(date)} style={[styles.date, { backgroundColor: background }]}>
      <Text size={12} weight="semibold" color={text} center maxFontSizeMultiplier={1.2}>{format.shortMonth(date)}</Text>
      <Text size={19} weight="strong" color={text} center maxFontSizeMultiplier={1.2} style={styles.day}>{Number(date.slice(8))}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  intro: { marginHorizontal: 6 },
  date: { minWidth: 48, minHeight: 50, paddingHorizontal: 4, borderRadius: isIos ? 14 : 12, alignItems: "center", justifyContent: "center" },
  day: { lineHeight: 23 },
});
