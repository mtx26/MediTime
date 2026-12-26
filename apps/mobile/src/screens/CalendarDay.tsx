import { type Day, keys, today, weekDays } from "@meditime/client";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ellipsis, EllipsisVertical, Pill, TriangleAlert } from "lucide-react-native";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { hooks, queries, queryClient } from "../client";
import { useFormat } from "../i18n";
import { isIos, useColors } from "../theme";
import { Button } from "../ui/Button";
import { Banner, Group, Label, Row } from "../ui/Group";
import { moments } from "../ui/moments";
import { Screen } from "../ui/Screen";
import { Failure, Loading } from "../ui/states";
import { Text } from "../ui/Text";
import { Tour } from "../ui/Tour";
import { WeekStrip } from "../ui/WeekStrip";
import { CalendarActions } from "./CalendarActions";
import { NoMedicines } from "./NoMedicines";

/** A calendar opens on one day: today first. */
export default function CalendarDay() {
  const { calendarId } = useLocalSearchParams<{ calendarId: string }>();
  const { t } = useTranslation();
  const format = useFormat();
  const router = useRouter();
  const colors = useColors();
  const [menu, setMenu] = useState(false);
  const { top } = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [day, setDay] = useState<Day>(today);
  const calendar = useQuery(queries.calendar(calendarId));
  // One entry per week in the cache; the previous week stays on screen while the next loads.
  const schedule = useQuery({ ...queries.schedule(calendarId, weekDays(day)[0]), placeholderData: keepPreviousData });
  const low = hooks.useLowStock(calendar.data);
  // Shared with the stock: already asked for. A calendar without medicines starts by adding some.
  const medicines = useQuery(queries.medicines(calendarId));
  const empty = medicines.data?.length === 0;
  const failed = [calendar, schedule].find((query) => query.isError && !query.data);
  const retry = () => void queryClient.invalidateQueries({ queryKey: keys.calendar(calendarId) });
  if (failed) return <Screen center leave="back" tabs><Failure error={failed.error} onRetry={retry} /></Screen>;

  const intakes = schedule.data?.intakes.filter((intake) => intake.date === day);
  return (
    <Screen title={format.fullDay(day)} over={calendar.data?.name ?? " "} leave="back" tabs onRefresh={retry} action={calendar.data && { icon: isIos ? Ellipsis : EllipsisVertical, label: t("calendar_week.more"), onPress: () => setMenu(true) }}>
      {/* Everything the visit tells about is in the menu of the round button, at the top right. */}
      {calendar.data && !menu && <Tour page="calendar" targets={Object.fromEntries((["boxes", "pillbox", "share", "more"] as const).map((id) => [id, { x: Math.min(width, 640 + (width - 640) / 2) - 38, y: top + 66 }]))} />}
      {calendar.data && <CalendarActions calendar={calendar.data} visible={menu} onClose={() => setMenu(false)} />}
      {empty && calendar.data && <View style={styles.empty}><NoMedicines calendarId={calendarId} canEdit={calendar.data.role !== "viewer"} /></View>}
      {!empty && <>
      <WeekStrip day={day} onShow={setDay} />
      {!weekDays(today()).includes(day) && <Button kind="text" small onPress={() => setDay(today())}>{t("calendar_week.today")}</Button>}
      {calendar.data && <ToFill calendar={calendar.data} />}
      {low.length > 0 && <Banner icon={TriangleAlert} onPress={() => router.push(`/calendar/${calendarId}/boxes`)}>{format.lowStock(low)}</Banner>}
      {!intakes || schedule.isPlaceholderData ? <Loading cards={2} /> : intakes.length === 0 ? <Text size={16} muted center style={styles.nothing}>{t("calendar_week.nothing")}</Text> : moments.map(({ id, icon }) => {
        const taken = intakes.filter((intake) => intake.timeOfDay === id);
        return taken.length > 0 && (
          <View key={id} style={styles.moment}>
            <Label icon={icon} color={colors[id]}>{t(id)}</Label>
            <Group>
              {taken.map(({ medicineId, name, form, doseMg, tabletCount }) => <Row key={medicineId} title={name} text={format.dose(doseMg)} right={<Text size={20} weight="strong">{format.amount(tabletCount, form)}</Text>} />)}
            </Group>
          </View>
        );
      })}
      </>}
    </Screen>
  );
}

/** The pillbox is offered only while it is still to prepare. */
function ToFill({ calendar }: { calendar: { id: string; role: string; stockDecrement: "daily" | "pillbox" } }) {
  const { t } = useTranslation();
  const router = useRouter();
  const week = hooks.useWeekToFill(calendar);
  return week && <Button icon={Pill} onPress={() => router.push(`/calendar/${calendar.id}/pillbox?week=${week}`)}>{t("pillbox.fill")}</Button>;
}

const styles = StyleSheet.create({ moment: { gap: 16 }, nothing: { paddingVertical: 24 }, empty: { alignItems: "center", gap: 14, paddingHorizontal: 12, paddingVertical: 48 } });
