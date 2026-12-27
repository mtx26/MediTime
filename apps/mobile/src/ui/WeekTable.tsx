import { addDays, type Day, type Form, today, weekDays } from "@meditime/client";
import { ChevronLeft, ChevronRight } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import { useFormat } from "../i18n";
import { isIos, useColors } from "../theme";
import { Button, IconButton } from "./Button";
import { Card } from "./Group";
import { moments } from "./moments";
import { useSkeleton } from "./skeleton";
import { Text } from "./Text";

type Intake = { date: Day; timeOfDay: (typeof moments)[number]["id"]; medicineId: string; name: string; form: Form; tabletCount: number };

/** The way to other weeks, for the page that shows a whole one. */
export function WeekNav({ day, onShow }: { day: Day; onShow: (day: Day) => void }) {
  const { t } = useTranslation();
  return (
    <View style={styles.nav}>
      <IconButton icon={ChevronLeft} label={t("calendar_week.previous")} onPress={() => onShow(addDays(day, -7))} />
      <Button kind="text" small style={styles.today} onPress={() => onShow(today())}>{t("calendar_week.today")}</Button>
      <IconButton icon={ChevronRight} label={t("calendar_week.next")} onPress={() => onShow(addDays(day, 7))} />
    </View>
  );
}

/** The week like a pillbox, one column a day: for a tablet. */
export function WeekTable({ day, intakes }: { day: Day; intakes: Intake[] }) {
  const { t } = useTranslation();
  const format = useFormat();
  const colors = useColors();
  const skeleton = useSkeleton();
  // The box of today is a box like the others while what it holds is still to come.
  const days = weekDays(day), now = skeleton ? null : today();
  // A moment nobody takes anything at has no row.
  const used = moments.filter(({ id }) => intakes.some((intake) => intake.timeOfDay === id));
  if (used.length === 0) return <Card><Text size={16} muted center style={styles.nothing}>{t("calendar_week.nothing_week")}</Text></Card>;
  return (
    <Card style={styles.table}>
      <View style={styles.row}>
        <View style={styles.moment} />
        {days.map((d) => {
          const color = d === now ? colors.onPrimary : undefined;
          return (
            <View key={d} accessible accessibilityRole="header" accessibilityLabel={format.fullDay(d)} style={[styles.cell, styles.day, d === now && { backgroundColor: colors.primary }]}>
              <Text size={14} color={color ?? colors.muted} center maxFontSizeMultiplier={1.3}>{format.weekday(d)}</Text>
              <Text size={19} weight="strong" color={color} center maxFontSizeMultiplier={1.3}>{Number(d.slice(8))}</Text>
            </View>
          );
        })}
      </View>
      {used.map(({ id, icon: Icon }) => (
        <View key={id} style={styles.row}>
          <View style={styles.moment}>
            <Icon size={22} color={colors[id]} strokeWidth={2.2} />
            <Text size={14} weight="semibold" center maxFontSizeMultiplier={1.3}>{t(id)}</Text>
          </View>
          {days.map((d) => {
            const taken = intakes.filter((intake) => intake.date === d && intake.timeOfDay === id);
            const label = `${format.fullDay(d)}, ${t(id)} : ${taken.map((intake) => `${intake.name} ${format.amount(intake.tabletCount, intake.form)}`).join(", ") || t("intakes.nothing")}`;
            return (
              <View key={d} accessible accessibilityLabel={label} style={[styles.cell, styles.slot, { backgroundColor: d === now ? colors.soft.background : colors.background }]}>
                {taken.map((intake) => (
                  <View key={intake.medicineId} style={styles.intake}>
                    <Text size={14} style={styles.name}>{intake.name}</Text>
                    <Text size={16} weight="strong" color={colors[id]} style={styles.amount}>{format.amount(intake.tabletCount, intake.form)}</Text>
                  </View>
                ))}
              </View>
            );
          })}
        </View>
      ))}
    </Card>
  );
}

const radius = isIos ? 14 : 10;
const styles = StyleSheet.create({
  nav: { flexDirection: "row", alignItems: "center", gap: 4 },
  today: { alignSelf: "auto" },
  nothing: { paddingVertical: 24 },
  table: { padding: 12, gap: 6 },
  row: { flexDirection: "row", gap: 6 },
  moment: { width: 78, alignItems: "center", justifyContent: "center", gap: 4 },
  cell: { flex: 1, minWidth: 0, borderRadius: radius },
  day: { paddingVertical: 6 },
  slot: { minHeight: 96, padding: 9, gap: 8 },
  intake: { flexDirection: "row", flexWrap: "wrap", columnGap: 6, justifyContent: "space-between" },
  /** A name longer than the box is cut into two lines. */
  name: { flexShrink: 1, maxWidth: "100%" },
  amount: { marginLeft: "auto" },
});
