import { today } from "@meditime/client";
import { useQueries, useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { TriangleAlert, Users } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import { hooks, queries, queryClient } from "../client";
import { useFormat } from "../i18n";
import { Button } from "../ui/Button";
import { Avatar, Card, Group, Label, nameOf, Row, Tag, Tile, Value } from "../ui/Group";
import { Screen } from "../ui/Screen";
import { Skeleton } from "../ui/skeleton";
import { Failure, Message } from "../ui/states";
import { Text } from "../ui/Text";
import { Pairs } from "../ui/wide";

type Calendar = { id: string; name: string; role: "owner" | "admin" | "editor" | "viewer"; stockDecrement: "daily" | "pillbox" };

export default function SharedCalendars() {
  const { t } = useTranslation();
  const format = useFormat();
  const router = useRouter();
  const calendars = useQuery(queries.calendars());
  const all = calendars.data ?? [];
  const members = useQueries({ queries: all.map(({ id }) => queries.members(id)) });
  const title = t("shared_tab.title");
  if (!calendars.data || members.some((query) => query.isPending)) {
    if (!calendars.isError) return <Skeleton><SharedCalendars /></Skeleton>;
    return <Screen title={title} tabs center><Failure error={calendars.error} onRetry={() => void calendars.refetch()} /></Screen>;
  }
  const people = new Map(all.map(({ id }, index) => [id, members[index].data ?? []]));
  const withMe = all.filter(({ role }) => role !== "owner");
  const byMe = all.filter(({ id, role }) => role === "owner" && people.get(id)!.length > 1);
  if (withMe.length + byMe.length === 0) return <Screen title={title} tabs center><Message icon={Users} title={t("shared_tab.empty_title")}>{t("shared_tab.empty_text")}</Message></Screen>;

  /** `Claire, Paul et 1 invitation` */
  const summary = (id: string) => {
    const others = people.get(id)!.filter(({ role }) => role !== "owner");
    const waiting = others.filter(({ acceptedAt }) => !acceptedAt).length;
    return format.list([...others.filter(({ acceptedAt }) => acceptedAt).map((person) => nameOf(person).split(" ")[0]), ...(waiting ? [t("shared_tab.invited", { count: waiting })] : [])]);
  };
  return (
    <Screen wide title={title} tabs onRefresh={() => void queryClient.invalidateQueries()}>
      {withMe.length > 0 && <Label>{t("shared_tab.with_me")}</Label>}
      <Pairs>{withMe.map((calendar) => <WithMe key={calendar.id} calendar={calendar} owner={people.get(calendar.id)!.find(({ role }) => role === "owner")} />)}</Pairs>
      {byMe.length > 0 && <Label>{t("shared_tab.by_me")}</Label>}
      <Group>
        {byMe.map(({ id, name }) => <Row key={id} title={name} text={summary(id)} left={<Tile icon={Users} />} right={<Value>{t("shared_tab.manage")}</Value>} onPress={() => router.push(`/calendar/${id}/share`)} />)}
      </Group>
    </Screen>
  );
}

function WithMe({ calendar, owner }: { calendar: Calendar; owner?: { name: string | null; email: string; image: string | null } }) {
  const { t } = useTranslation();
  const format = useFormat();
  const router = useRouter();
  const day = today();
  const { data } = useQuery(queries.schedule(calendar.id, day));
  const low = hooks.useLowStock(calendar);
  return (
    <Card>
      <View style={styles.head}>
        {owner && <Avatar person={owner} />}
        <View style={styles.fill}>
          <Text size={20} weight="bold">{calendar.name}</Text>
          {owner && <Text size={14} muted>{t("shared_tab.by", { name: nameOf(owner) })}</Text>}
        </View>
        <Tag tone="neutral">{t(`sharing.${calendar.role}`)}</Tag>
      </View>
      <Text size={15} muted>{data ? format.dayCount(data.intakes.filter((intake) => intake.date === day).map((intake) => intake.timeOfDay)) : " "}</Text>
      {low.length > 0 && <Tag tone="warning" icon={TriangleAlert}>{format.lowStock(low)}</Tag>}
      <Button kind="soft" label={`${t("shared_tab.see_day")} : ${calendar.name}`} onPress={() => router.push(`/calendar/${calendar.id}`)}>{t("shared_tab.see_day")}</Button>
    </Card>
  );
}

const styles = StyleSheet.create({ head: { flexDirection: "row", alignItems: "center", gap: 12 }, fill: { flex: 1 } });
