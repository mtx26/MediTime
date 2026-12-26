import { firstOf, previewDays, type PreviewWeek, stepOf, type Form, type IntakeLine, type IntakeSchedule, intervalOf, maxSchedules, parseTablets, readLine, tabletsOn, today, toLine } from "@meditime/client";
import { Plus, Trash2 } from "lucide-react-native";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, View } from "react-native";
import { useFormat } from "../i18n";
import { storage } from "../storage";
import { useColors } from "../theme";
import { Button } from "../ui/Button";
import { Choice } from "../ui/Choice";
import { Stepper } from "../ui/controls";
import { DayRow, DurationRow } from "../ui/Days";
import { Card, Group, Label, Row } from "../ui/Group";
import { moments } from "../ui/moments";
import { Screen } from "../ui/Screen";
import { Text } from "../ui/Text";
import { IntakeSummary } from "./IntakeSummary";

/** Every intake of a medicine, one card each, with what they add up to over the coming week. */
export function IntakeEditor({ over, form, lines, onChange, onAdd, onLeave, onDone }: {
  over: string; form: Form; lines: IntakeLine[]; onChange: (lines: IntakeLine[]) => void; onAdd: () => void; onLeave: () => void; onDone: (schedules: IntakeSchedule[]) => void;
}) {
  const { t } = useTranslation();
  const format = useFormat();
  const colors = useColors();
  const valid = lines.map(readLine).filter((schedule) => schedule !== null);
  return (
    <Screen title={t("medicine_form.when")} over={over} leave="close" onLeave={onLeave} footer={<Button disabled={valid.length < lines.length} onPress={() => onDone(valid)}>{t("intake_editor.ok")}</Button>}>
      <Card soft><IntakeSummary schedules={valid} form={form} icons /></Card>
      {valid.length > 0 && <ComingWeek schedules={valid} />}
      {lines.length > 0 && <Label>{t("intake_editor.list")}</Label>}
      {lines.map((line) => {
        const change = (values: Partial<IntakeLine>) => onChange(lines.map((other) => (other === line ? { ...line, ...values } : other)));
        const interval = intervalOf(line) ?? 1, tablets = parseTablets(line.tablets) ?? 1, schedule = readLine(line);
        return (
          <Group key={line.key}>
            <View style={styles.head}>
              <View style={styles.fill}>
                <Choice label={t("intake_editor.moment")} value={line.timeOfDay} onChange={(timeOfDay) => change({ timeOfDay })} options={moments.map(({ id, icon }) => ({ id, icon, color: colors[id], label: t(id) }))} />
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel={t("intake_editor.remove")} onPress={() => onChange(lines.filter((other) => other !== line))} style={styles.remove}><Trash2 size={20} color={colors.danger.text} strokeWidth={2} /></Pressable>
            </View>
            <Row title={format.unit(form)} right={<Stepper label={format.unit(form)} value={tablets} text={format.tablets(tablets)} step={stepOf(form)} min={stepOf(form)} max={99} parse={parseTablets} onChange={(next) => change({ tablets: format.tablets(next) })} />} />
            <Row title={t("intake_add.mode_every")} text={interval === 1 ? t("intake_editor.every_day_hint") : undefined} right={<Stepper label={t("intake_add.mode_every")} value={interval} text={String(interval)} min={1} max={365} onChange={(next) => change({ interval: String(next) })} />} />
            {/* An everyday intake that has begun has no first day worth showing. */}
            {(interval > 1 || firstOf(line) > today()) && <DayRow label={t("intake_editor.first")} value={firstOf(line)} onChange={(startDate) => change({ startDate })} />}
            <DurationRow value={line.duration} first={firstOf(line)} text={schedule ? `${t(line.timeOfDay)}${t("intake_editor.colon")}${format.intakes([{ ...schedule, endDate: null }], form)}` : t(line.timeOfDay)} onChange={(duration) => change({ duration })} />
          </Group>
        );
      })}
      <Button kind="soft" icon={Plus} disabled={lines.length >= maxSchedules} onPress={onAdd}>{t("intake_editor.add")}</Button>
    </Screen>
  );
}

export const linesOf = (schedules: IntakeSchedule[], tablets: (count: number) => string) => schedules.map((schedule) => toLine(schedule, tablets));

/** Tablets of the next seven days. With one moment (`single`), its icon is not repeated. */
export function ComingWeek({ schedules, single }: { schedules: IntakeSchedule[]; single?: boolean }) {
  const { t } = useTranslation();
  const format = useFormat();
  const colors = useColors();
  // A choice of this phone: some think in days to come, others in weeks, as their pillbox is made.
  const [mode, setMode] = useState<PreviewWeek>("next");
  useEffect(() => { void storage.get("preview").then((saved) => { if (saved === "week") setMode("week"); }, () => undefined); }, []);
  const other = mode === "week" ? "next" : "week";
  const days = previewDays(mode);
  const used = moments.filter(({ id }) => schedules.some((s) => s.timeOfDay === id));
  return (
    <>
      <View style={styles.previewHead}>
        <View style={styles.fill}><Label>{t(mode === "week" ? "intake_editor.this_week" : "intake_editor.next_days")}</Label></View>
        {<Pressable accessibilityRole="button" hitSlop={10} onPress={() => { void storage.set("preview", other).catch(() => undefined); setMode(other); }}><Text size={14} weight="semibold" color={colors.primary}>{t(mode === "week" ? "intake_editor.show_next" : "intake_editor.show_week")}</Text></Pressable>}
      </View>
      <Card style={styles.week}>
        <View style={styles.line}>
          {!single && <View style={styles.icon} />}
          {days.map((d) => (
            <View key={d} accessible accessibilityLabel={format.fullDay(d)} style={styles.fill}>
              <Text size={12} weight={d === today() && !single ? "strong" : undefined} color={d === today() && !single ? colors.primary : colors.muted} center maxFontSizeMultiplier={1.3}>{single ? format.weekday(d) : `${format.weekday(d)}\n${Number(d.slice(8))}`}</Text>
            </View>
          ))}
        </View>
        {used.map(({ id, icon: Icon }) => (
          <View key={id} style={[styles.line, !single && { borderTopWidth: 1, borderTopColor: colors.separator, paddingTop: 8 }]}>
            {!single && <View accessible accessibilityLabel={t(id)} style={styles.icon}><Icon size={18} color={colors[id]} strokeWidth={2.2} /></View>}
            {days.map((d) => { const count = tabletsOn(schedules.filter((s) => s.timeOfDay === id), d); return <Text key={d} weight="strong" center maxFontSizeMultiplier={1.3} style={styles.fill}>{count ? format.tablets(count) : "–"}</Text>; })}
          </View>
        ))}
      </Card>
    </>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", paddingRight: 6 },
  fill: { flex: 1 },
  previewHead: { flexDirection: "row", alignItems: "flex-end", gap: 12, paddingRight: 16 },
  remove: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  week: { paddingVertical: 12, paddingHorizontal: 10, gap: 8 },
  line: { flexDirection: "row", alignItems: "center" },
  icon: { width: 30, alignItems: "center" },
});
