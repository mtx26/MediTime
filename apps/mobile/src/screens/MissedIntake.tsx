import { addDays, today } from "@meditime/client";
import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Check } from "lucide-react-native";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, View } from "react-native";
import { mutations, queries, useAction } from "../client";
import { useFormat } from "../i18n";
import { isIos, shape, useColors } from "../theme";
import { Button } from "../ui/Button";
import { Card, Group, Label, Row, Value } from "../ui/Group";
import { moments } from "../ui/moments";
import { Screen } from "../ui/Screen";
import { Skeleton } from "../ui/skeleton";
import { Failure } from "../ui/states";
import { Text } from "../ui/Text";
import { toast } from "../ui/Toasts";

/** One intake that was not taken, among those of the last seven days: its tablets go back into the stock. */
export default function MissedIntake() {
  const { calendarId } = useLocalSearchParams<{ calendarId: string }>();
  const { t } = useTranslation();
  const format = useFormat();
  const colors = useColors();
  const now = today();
  const days = Array.from({ length: 7 }, (_, i) => addDays(now, i - 6));
  const [day, setDay] = useState(now);
  const calendar = useQuery(queries.calendar(calendarId));
  const schedule = useQuery(queries.schedule(calendarId, day));
  const medicines = useQuery(queries.medicines(calendarId));
  const missed = useQuery(queries.missedIntakes(calendarId, days[0], now));
  const byPillbox = calendar.data?.stockDecrement === "pillbox";
  const pillbox = useQuery({ ...queries.pillbox(calendarId, day), enabled: byPillbox });

  const all = [calendar, schedule, medicines, missed, ...(byPillbox ? [pillbox] : [])];
  const failed = all.find((query) => query.isError && !query.data);
  if (failed) return <Screen center leave="back" tabs><Failure error={failed.error} onRetry={() => all.forEach((query) => void query.refetch())} /></Screen>;

  const ready = calendar.data && medicines.data && missed.data && schedule.data && (!byPillbox || pillbox.data);
  return (
    <Screen title={t("missed.title")} over={calendar.data?.name ?? " "} leave="back" tabs>
      <View style={[styles.days, { backgroundColor: colors.card }]}>
        {days.map((d) => {
          const selected = d === day;
          return (
            <Pressable key={d} accessibilityRole="button" accessibilityLabel={format.fullDay(d)} accessibilityState={{ selected }} onPress={() => setDay(d)} style={[styles.day, selected && { backgroundColor: colors.primary }]}>
              <Text size={12} color={selected ? colors.onPrimary : colors.muted} maxFontSizeMultiplier={1.3}>{format.weekday(d)}</Text>
              <Text size={17} weight="strong" color={selected ? colors.onPrimary : undefined} maxFontSizeMultiplier={1.3}>{Number(d.slice(8))}</Text>
            </Pressable>
          );
        })}
      </View>
      {ready ? <Intakes calendarId={calendarId} day={day} first={days[0]} /> : <Skeleton part><Intakes calendarId={calendarId} day={day} first={days[0]} /></Skeleton>}
    </Screen>
  );
}

/** The intakes of that day, once all that says whether they can be given back is known. */
function Intakes({ calendarId, day, first }: { calendarId: string; day: string; first: string }) {
  const { t } = useTranslation();
  const format = useFormat();
  const colors = useColors();
  const router = useRouter();
  // Already asked for by the page.
  const { data: calendar } = useQuery(queries.calendar(calendarId));
  const { data: schedule } = useQuery(queries.schedule(calendarId, day));
  const { data: medicines } = useQuery(queries.medicines(calendarId));
  const { data: missed } = useQuery(queries.missedIntakes(calendarId, first, today()));
  const byPillbox = calendar?.stockDecrement === "pillbox";
  const { data: pillbox } = useQuery({ ...queries.pillbox(calendarId, day), enabled: byPillbox });
  const record = useAction(mutations.recordMissedIntakes(calendarId));
  const undo = useAction(mutations.unrecordMissedIntakes(calendarId));
  if (!calendar || !schedule || !medicines || !missed) return null;

  const canEdit = calendar.role !== "viewer";
  // Nothing left the stock that week: there is nothing to give back.
  const notPrepared = byPillbox && pillbox && !pillbox.fill;
  const intakes = schedule.intakes.filter((i) => i.date === day);
  return (
    <>
      {notPrepared && intakes.length > 0 && <Card soft><Text size={15}>{t("missed.not_prepared")}</Text></Card>}
      {intakes.length === 0 && <Text size={16} muted center style={styles.nothing}>{t("calendar_week.nothing")}</Text>}
      {moments.map(({ id, icon }) => {
        const own = intakes.filter((i) => i.timeOfDay === id);
        return own.length > 0 && (
          <View key={id} style={styles.moment}>
            <Label icon={icon} color={colors[id]}>{t(id)}</Label>
            <Group>
              {own.map((intake) => {
                const tracked = (medicines.find((m) => m.id === intake.medicineId)?.boxCapacity ?? 0) > 0;
                const on = missed.some((m) => m.medicineId === intake.medicineId && m.date === day && m.timeOfDay === id);
                const asked = { medicineId: intake.medicineId, from: day, to: day, timeOfDay: id };
                const toggle = () => {
                  if (on) undo.mutate(asked);
                  else record.mutate(asked, { onSuccess: ({ tablets }) => { if (!tablets) toast(t("missed.nothing_back")); } });
                };
                return (
                  <Row
                    key={intake.medicineId}
                    height={64}
                    title={intake.name}
                    text={on ? t("missed.given_back") : [format.dose(intake.doseMg), format.quantity(intake.tabletCount, intake.form), !tracked && t("medicine_list.untracked")].filter(Boolean).join(", ")}
                    right={canEdit && tracked && (!notPrepared || on) && (
                      <Button kind={on ? "danger" : "soft"} small icon={on ? Check : undefined} selected={on} label={`${t("missed.missed")} : ${intake.name}`} disabled={record.isPending || undo.isPending} style={{ alignSelf: "center" }} onPress={toggle}>{t("missed.missed")}</Button>
                    )}
                  />
                );
              })}
            </Group>
          </View>
        );
      })}
      {canEdit && <Group><Row height={64} title={t("missed.several")} text={t("missed.why")} right={<Value />} onPress={() => router.push(`/calendar/${calendarId}/missed-days`)} /></Group>}
    </>
  );
}

const styles = StyleSheet.create({
  days: { flexDirection: "row", padding: 6, borderRadius: shape.radius },
  day: { flex: 1, minHeight: 58, borderRadius: isIos ? 16 : 14, alignItems: "center", justifyContent: "center", gap: 2 },
  moment: { gap: 16 },
  nothing: { paddingVertical: 24 },
});
