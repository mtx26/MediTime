import { addDays, type Form, today } from "@meditime/client";
import { useIsFocused } from "@react-navigation/native";
import { useQuery } from "@tanstack/react-query";
import * as Linking from "expo-linking";
import { useRouter } from "expo-router";
import { Bell, Check, type LucideIcon, LogOut, Pill, TriangleAlert, UserX, Users, X } from "lucide-react-native";
import { type ReactNode, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import { hooks, mutations, queries, queryClient, useAction } from "../client";
import { useFormat } from "../i18n";
import { usePushStatus } from "../push";
import { Button } from "../ui/Button";
import { confirm } from "../ui/confirm";
import { Banner, Card, Group, Label, Row, Tile, type ToneName } from "../ui/Group";
import { Screen } from "../ui/Screen";
import { Failure, Loading, Message } from "../ui/states";
import { Text } from "../ui/Text";
import { useAnswer } from "./invitations";
import { useRefill } from "./stock";

const kinds = {
  invitation_accepted: { icon: Check, tone: "good", text: "notice.accepted" },
  invitation_declined: { icon: X, tone: "neutral", text: "notice.declined" },
  member_left: { icon: LogOut, tone: "neutral", text: "notice.left" },
  member_removed: { icon: UserX, tone: "warning", text: "notice.removed" },
  pillbox_filled: { icon: Pill, tone: "soft", text: "notice.filled" },
} as const;

/** What waits for the person first, as it is now; then what happened. */
export default function Notifications() {
  const { t } = useTranslation();
  const format = useFormat();
  const router = useRouter();
  const calendars = useQuery(queries.calendars());
  const notifications = useQuery(queries.notifications());
  const invitations = useQuery(queries.invitations());
  const { mutate: readAll } = useAction(mutations.readAllNotifications());
  const remove = useAction(mutations.deleteNotification());
  const unread = notifications.data?.some((n) => !n.readAt) ?? false;
  // Tabs stay mounted behind the others: only what was looked at is read.
  const focused = useIsFocused();
  useEffect(() => { if (unread && focused) readAll(); }, [unread, focused, readAll]);
  const toBuy = hooks.useToBuy(calendars.data ?? []);
  const [push] = usePushStatus();
  // Once refused, only the system's settings can allow them again.
  const off = push === "denied" && <Banner icon={Bell} onPress={() => void Linking.openSettings().catch(() => undefined)}>{t("notice.push_off")}</Banner>;

  const all = [calendars, notifications, invitations];
  const title = t("notice.title");
  const failed = all.find((query) => query.isError && !query.data);
  if (failed) return <Screen title={title} tabs center><Failure error={failed.error} onRetry={() => all.forEach((query) => void query.refetch())} /></Screen>;
  if (!calendars.data || !notifications.data || !invitations.data) return <Screen title={title} tabs><Loading /></Screen>;

  // Low stocks and invitations are shown above from their present state, not from when they were told.
  const info = notifications.data.flatMap((n) => (n.type in kinds ? [{ ...n, ...kinds[n.type as keyof typeof kinds], data: n.data as { calendarName?: string | null; actorName?: string | null } }] : []));
  const when = (at: string) => {
    const day = today(new Date(at));
    return day === today() ? t("calendar_week.today") : day > addDays(today(), -7) ? format.weekday(day) : format.shortDay(day);
  };
  if (toBuy.length + invitations.data.length + info.length === 0) return <Screen title={title} tabs center above={off}><Message icon={Bell} title={t("notice.empty_title")}>{t("notice.empty_text")}</Message></Screen>;
  const erase = (id: string, line: string) => confirm({ title: t("notice.delete_title"), text: line, yes: t("notice.delete"), no: t("cancel"), onYes: () => remove.mutate(id) });
  return (
    <Screen title={title} tabs onRefresh={() => void queryClient.invalidateQueries()}>
      {off}
      {toBuy.length + invitations.data.length > 0 && <Label>{t("notice.todo")}</Label>}
      {toBuy.map(({ calendar, medicine }) => <ToBuy key={medicine.id} calendar={calendar} medicine={medicine} />)}
      {invitations.data.map((invitation) => <Invited key={invitation.id} invitation={invitation} />)}
      {info.length > 0 && <Label>{t("notice.info")}</Label>}
      <Group>
        {info.map(({ id, icon, tone, text, type, data, calendarId, createdAt }) => {
          const line = t(text, { name: data.actorName || t("calendar_list.someone") });
          const open = calendarId && type !== "member_removed" && calendars.data.some((c) => c.id === calendarId);
          return <Row key={id} title={line} text={data.calendarName ?? undefined} left={<Tile icon={icon} tone={tone} />} right={<Text size={13} muted>{when(createdAt)}</Text>} height={66} onLongPress={() => erase(id, line)} onPress={open ? () => router.push(`/calendar/${calendarId}`) : undefined} />;
        })}
      </Group>
    </Screen>
  );
}

/** One thing to do: what it is, then its buttons. */
function Task({ icon, tone, title, text, children }: { icon: LucideIcon; tone?: ToneName; title: string; text: string; children?: ReactNode }) {
  return (
    <Card>
      <View style={styles.head}>
        <Tile icon={icon} tone={tone} />
        <View style={styles.fill}>
          <Text weight="semibold">{title}</Text>
          <Text size={14} muted>{text}</Text>
        </View>
      </View>
      {children && <View style={styles.buttons}>{children}</View>}
    </Card>
  );
}

type Medicine = { id: string; name: string; form: Form; boxCapacity: number; stock: number; until: string };

function ToBuy({ calendar, medicine }: { calendar: { id: string; name: string; role: string }; medicine: Medicine }) {
  const { t } = useTranslation();
  const format = useFormat();
  const { refill, busy } = useRefill(calendar.id);
  return (
    <Task icon={TriangleAlert} tone="warning" title={t("notice.buy", { name: medicine.name })} text={medicine.until < today() ? t(medicine.stock > 0 ? "notice.stock_left" : "notice.empty_stock", { calendar: calendar.name, tablets: format.amount(medicine.stock, medicine.form) }) : t("notice.enough", { calendar: calendar.name, date: format.day(medicine.until) })}>
      {calendar.role !== "viewer" && <Button kind="soft" small style={styles.fill} busy={busy} label={`${t("medicine_list.refill")} : ${medicine.name}`} onPress={() => refill(medicine)}>{t("medicine_list.refill")}</Button>}
    </Task>
  );
}

function Invited({ invitation }: { invitation: { id: string; role: string; calendarName: string; invitedBy: string | null } }) {
  const { t } = useTranslation();
  const { accept, decline, busy } = useAnswer(invitation.id);
  return (
    <Task icon={Users} title={t("invitation.title", { name: invitation.invitedBy || t("calendar_list.someone") })} text={t(invitation.role === "viewer" ? "invitation.view" : "invitation.edit", { calendar: invitation.calendarName })}>
      <Button kind="soft" small style={styles.fill} disabled={busy} onPress={() => accept()}>{t("calendar_list.accept")}</Button>
      <Button kind="glass" small style={styles.fill} disabled={busy} onPress={() => decline()}>{t("calendar_list.decline")}</Button>
    </Task>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: 12 },
  fill: { flex: 1 },
  buttons: { flexDirection: "row", gap: 10 },
});
