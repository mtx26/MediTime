import { addMonths, type Day, type Duration, durationAs, endOf, monthWeeks, weekDays } from "@meditime/client";
import { ChevronLeft, ChevronRight, type LucideIcon } from "lucide-react-native";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, View } from "react-native";
import { useFormat } from "../i18n";
import { isIos, useColors } from "../theme";
import { Button } from "./Button";
import { Segments, Stepper } from "./controls";
import { Card, Group, Row, Value } from "./Group";
import { Sheet } from "./Sheet";
import { Text } from "./Text";

/** A month where one day is chosen. */
export function MonthGrid({ value, min, max, onPick }: { value: Day; min?: Day; max?: Day; onPick: (day: Day) => void }) {
  const { t } = useTranslation();
  const format = useFormat();
  const colors = useColors();
  const [month, setMonth] = useState(value);
  const arrow = (Icon: LucideIcon, label: string, by: number) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => setMonth(addMonths(month, by))} style={styles.arrow}><Icon size={20} color={colors.primary} strokeWidth={2.4} /></Pressable>
  );
  return (
    <Card style={{ gap: 4 }}>
      <View style={styles.week}>
        <Text accessibilityLiveRegion="polite" weight="strong" style={styles.fill}>{format.month(month)}</Text>
        {arrow(ChevronLeft, t("calendar_week.previous_month"), -1)}
        {arrow(ChevronRight, t("calendar_week.next_month"), 1)}
      </View>
      <View style={styles.week} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {weekDays(value).map((d) => <Text key={d} size={12} muted center style={styles.fill}>{format.weekday(d)}</Text>)}
      </View>
      {monthWeeks(month).map((week) => (
        <View key={week[0]} style={styles.week}>
          {week.map((d) => {
            if (d.slice(0, 7) !== month.slice(0, 7)) return <View key={d} style={styles.fill} />;
            const selected = d === value, disabled = (min !== undefined && d < min) || (max !== undefined && d > max);
            return (
              <Pressable key={d} accessibilityRole="button" accessibilityLabel={format.fullDay(d)} accessibilityState={{ selected, disabled }} disabled={disabled} onPress={() => onPick(d)} style={styles.cell}>
                <View style={[styles.day, selected && { backgroundColor: colors.primary }, disabled && { opacity: 0.35 }]}>
                  <Text size={16} weight={selected ? "strong" : undefined} color={selected ? colors.onPrimary : undefined} maxFontSizeMultiplier={1.4}>{Number(d.slice(8))}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
    </Card>
  );
}

/** A date in a form: touching it opens the month. `text` replaces it while the date says nothing useful. */
export function DayRow({ label, value, text, min, max, onChange }: { label: string; value: Day; text?: string; min?: Day; max?: Day; onChange: (day: Day) => void }) {
  const format = useFormat();
  const [open, setOpen] = useState(false);
  const shown = text ?? format.day(value);
  return (
    <>
      <Row title={label} height={54} label={`${label} : ${shown}`} right={<Value>{shown}</Value>} onPress={() => setOpen(true)} />
      <Sheet title={label} visible={open} onClose={() => setOpen(false)}>
        <MonthGrid key={value} value={value} min={min} max={max} onPick={(day) => { onChange(day); setOpen(false); }} />
      </Sheet>
    </>
  );
}

type DurationProps = { value: Duration; first: Day; onChange: (duration: Duration) => void };

/** Without end, until a day, or for a number of days. `sheet`: the month is shown in full, and the last day in words. */
export function DurationChoice({ value, first, onChange, sheet }: DurationProps & { sheet?: boolean }) {
  const { t } = useTranslation();
  const format = useFormat();
  const end = endOf(value, first);
  const label = t("intake_editor.until");
  return (
    <>
      <Segments
        label={label}
        value={value.kind}
        onChange={(kind) => onChange(durationAs(kind, value, first))}
        options={[{ id: "none", label: t("intake_editor.no_end") }, { id: "until", label: t("intake_editor.until_day") }, { id: "days", label: t("intake_editor.for_days") }]}
      />
      {value.kind === "until" && (sheet
        ? <MonthGrid value={value.day} min={first} onPick={(day) => onChange({ kind: "until", day })} />
        : <Group><DayRow label={t("intake_editor.last_day_field")} value={value.day} min={first} onChange={(day) => onChange({ kind: "until", day })} /></Group>)}
      {value.kind === "days" && (
        <Group>
          <Row title={t("intake_editor.day_count")} text={t("intake_editor.counted_from", { date: format.day(first) })} height={66} right={<Stepper label={t("intake_editor.day_count")} value={Number(value.days)} text={value.days} min={1} max={3650} onChange={(days) => onChange({ kind: "days", days: String(days) })} />} />
        </Group>
      )}
      {end === undefined
        ? <Text accessibilityRole="alert" size={15}>{t("intake_editor.end_before_start")}</Text>
        : (sheet || value.kind === "days") && <Card soft style={{ paddingVertical: 12 }}><Text size={16}>{end === null ? t("intake_editor.no_end_text") : `${t("intake_editor.last_day")} ${format.fullDay(end)}`}</Text></Card>}
    </>
  );
}

export function DurationRow({ value, first, text, onChange }: DurationProps & { /** What is taken, to know which intake this is. */ text: string }) {
  const { t } = useTranslation();
  const format = useFormat();
  const [open, setOpen] = useState(false);
  const label = t("intake_editor.until");
  const end = endOf(value, first);
  const shown = end ? format.day(end) : end === null ? t("intake_editor.no_end") : "?";
  return (
    <>
      <Row title={label} height={54} label={`${label} ${shown}`} right={<Value>{shown}</Value>} onPress={() => setOpen(true)} />
      <Sheet title={label} text={text} visible={open} onClose={() => setOpen(false)}>
        <DurationChoice sheet value={value} first={first} onChange={onChange} />
        <Button disabled={end === undefined} onPress={() => setOpen(false)}>{t("intake_editor.ok")}</Button>
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  week: { flexDirection: "row", alignItems: "center" },
  fill: { flex: 1 },
  arrow: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  cell: { flex: 1, alignItems: "center", paddingVertical: isIos ? 1 : 0 },
  day: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
});
