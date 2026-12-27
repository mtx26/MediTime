import { today } from "@meditime/client";
import { useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { ChevronRight, Pill, Plus, Trash2, TriangleAlert } from "lucide-react-native";
import { Trans, useTranslation } from "react-i18next";
import { type ComponentRef, useRef, useState } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { hooks, queries, queryClient } from "../client";
import { useFormat } from "../i18n";
import { isIos, useColors } from "../theme";
import { Button } from "../ui/Button";
import { Card, Group, Row, Tag, Tile, Value } from "../ui/Group";
import { Screen } from "../ui/Screen";
import { Skeleton } from "../ui/skeleton";
import { Failure } from "../ui/states";
import { Text } from "../ui/Text";
import { Tour, type TourTarget } from "../ui/Tour";
import { Pairs, useRoom } from "../ui/wide";
import { useAnswer } from "./invitations";

export default function CalendarList() {
  const { t } = useTranslation();
  const router = useRouter();
  const calendars = useQuery(queries.calendars());
  const invitations = useQuery(queries.invitations());
  const deleted = useQuery(queries.calendars({ trash: true }));
  const add = () => router.push("/add-calendar");
  const { wide } = useRoom();
  const first = useRef<ComponentRef<typeof View>>(null);
  const [target, setTarget] = useState<TourTarget | null>(null);
  const { width } = useWindowDimensions();
  const { bottom } = useSafeAreaInsets();
  // The four tabs share the bottom of a phone; a wider screen puts them elsewhere, and the visit leaves them out.
  const tab = (index: number): TourTarget | null => (width < 700 ? { x: (width * (index + 0.5)) / 4, y: bottom + 92, above: true } : null);
  const trash = !!deleted.data?.length && (
    <Group><Row title={t("calendar_list.deleted")} left={<Tile icon={Trash2} tone="neutral" />} right={<Value>{deleted.data.length}</Value>} onPress={() => router.push("/deleted-calendars")} /></Group>
  );
  const title = t("calendar_list.title");

  if (!calendars.data) {
    if (!calendars.isError) return <Skeleton><CalendarList /></Skeleton>;
    return <Screen title={title} tabs center><Failure error={calendars.error} onRetry={() => void calendars.refetch()} /></Screen>;
  }
  if (calendars.data.length === 0 && !invitations.data?.length) {
    return (
      <Screen title={title} tabs center>
        <Image source={require("../../assets/icons/pills/1.00_pills.png") as number} style={styles.pill} accessible={false} />
        <Text accessibilityRole="header" size={22} weight="bold" center>{t("calendar_list.first_title")}</Text>
        <Text size={16} muted center>{t("calendar_list.first_text")}</Text>
        <Button icon={Plus} onPress={add}>{t("calendar_list.create")}</Button>
        {trash && <View style={styles.wide}>{trash}</View>}
      </Screen>
    );
  }
  return (
    <Screen
      wide
      title={title}
      tabs
      onRefresh={() => void queryClient.invalidateQueries()}
      action={isIos ? { icon: Plus, label: t("calendar_list.new"), onPress: add } : undefined}
      floating={!isIos && <Floating onPress={add} />}
    >
      {invitations.data?.map((invitation) => <Invited key={invitation.id} invitation={invitation} />)}
      <Pairs>
      {calendars.data.map((calendar, index) => (
        // The visit shows the first card: where it is on the page is only known once drawn.
        <View key={calendar.id} style={wide && styles.whole} ref={index === 0 ? first : undefined} collapsable={false} onLayout={index === 0 ? () => first.current?.measureInWindow((x, y, width, height) => setTarget({ x: x + 56, y: y + height + 14 })) : undefined}>
          <CalendarCard calendar={calendar} />
        </View>
      ))}
      </Pairs>
      {trash}
      {calendars.data.length > 0 && <Tour page="list" targets={{ card: target ?? undefined, shared: tab(1), bell: tab(2), account: tab(3) }} onCalendar={() => router.push(`/calendar/${calendars.data[0].id}`)} />}
    </Screen>
  );
}

type Calendar = { id: string; name: string; role: string; stockDecrement: "daily" | "pillbox" };

/** Touching the card opens the calendar; its only button is the pillbox, when it is still to prepare. */
function CalendarCard({ calendar }: { calendar: Calendar }) {
  const { wide } = useRoom();
  const { t } = useTranslation();
  const colors = useColors();
  const router = useRouter();
  const format = useFormat();
  const day = today();
  const { data } = useQuery(queries.schedule(calendar.id, day));
  const low = hooks.useLowStock(calendar);
  const toFill = hooks.useWeekToFill(calendar);
  const count = data ? format.dayCount(data.intakes.filter((intake) => intake.date === day).map((intake) => intake.timeOfDay)) : " ";
  return (
    <Card style={wide ? styles.whole : undefined}>
      <Pressable accessibilityRole="button" onPress={() => router.push(`/calendar/${calendar.id}`)} style={({ pressed }) => [styles.card, wide && styles.whole, pressed && { opacity: 0.55 }]}>
        <View style={styles.line}>
          <Text size={21} weight="bold" style={styles.fill}>{calendar.name}</Text>
          <Text size={14} muted>{t(calendar.role === "owner" ? "calendar_list.owner" : "calendar_list.shared")}</Text>
          <ChevronRight size={20} color={colors.muted} strokeWidth={2.3} />
        </View>
        <Text size={16} muted>{count}</Text>
        {low.length > 0 && <Tag tone="warning" icon={TriangleAlert}>{format.lowStock(low)}</Tag>}
      </Pressable>
      {toFill && <Button kind="soft" icon={Pill} onPress={() => router.push(`/calendar/${calendar.id}/pillbox?week=${toFill}`)}>{t("pillbox.fill")}</Button>}
    </Card>
  );
}

function Invited({ invitation }: { invitation: { id: string; role: string; calendarName: string; invitedBy: string | null } }) {
  const { t } = useTranslation();
  const colors = useColors();
  const { accept, decline, busy } = useAnswer(invitation.id);
  const color = isIos ? colors.text : colors.soft.text;
  return (
    <Card soft>
      <Text size={16} color={color}>
        <Trans
          i18nKey={`calendar_list.invited_${invitation.role === "viewer" ? "view" : "edit"}`}
          // As elements, not as values: Trans would read markup in names written by someone else.
          components={{ name: <Text size={16} weight="strong" color={color}>{invitation.invitedBy || t("calendar_list.someone")}</Text>, calendar: <Text size={16} color={color}>{invitation.calendarName}</Text> }}
        />
      </Text>
      <View style={styles.buttons}>
        <Button style={styles.fill} disabled={busy} onPress={() => accept()}>{t("calendar_list.accept")}</Button>
        <Button kind="glass" style={styles.fill} disabled={busy} onPress={() => decline()}>{t("calendar_list.decline")}</Button>
      </View>
    </Card>
  );
}

/** Android puts the main action of a page there. */
function Floating({ onPress }: { onPress: () => void }) {
  const { t } = useTranslation();
  const { soft } = useColors();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} android_ripple={{ color: "rgba(0,0,0,0.12)" }} style={[styles.floating, { backgroundColor: soft.background }]}>
      <Plus size={22} color={soft.text} />
      <Text size={14} weight="semibold" color={soft.text}>{t("calendar_list.new")}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: { width: 96, height: 96 },
  wide: { alignSelf: "stretch", marginTop: 12 },
  card: { gap: 12 },
  /** As tall as the card beside it, on a tablet: alone on its line, a card is as tall as what it says. */
  whole: { flexGrow: 1 },
  line: { flexDirection: "row", alignItems: "center", gap: 8 },
  fill: { flex: 1 },
  buttons: { flexDirection: "row", gap: 10 },
  floating: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, paddingLeft: 16, paddingRight: 20, borderRadius: 16, overflow: "hidden", boxShadow: "0 3px 8px rgba(0,0,0,0.2)" },
});
