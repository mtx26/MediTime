import { addDays, firstAnswers, stepOf, usualCount, type Form, type IntakeAnswers, intakeModes, type IntakeSchedule, maxCycle, parseTablets, schedulesFrom, today, weekDays } from "@meditime/client";
import { Plus } from "lucide-react-native";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, View } from "react-native";
import { useFormat } from "../i18n";
import { isIos, useColors } from "../theme";
import { Button } from "../ui/Button";
import { Chips, Stepper } from "../ui/controls";
import { DayRow, DurationChoice } from "../ui/Days";
import { Card, Group, Label, Row } from "../ui/Group";
import { moments } from "../ui/moments";
import { Screen } from "../ui/Screen";
import { Text } from "../ui/Text";
import { ComingWeek } from "./IntakeEditor";
import { IntakeSummary } from "./IntakeSummary";

/** Asks how a medicine is taken in everyday words, and turns the answers into schedules. */
export function AddIntake({ over, form, room, onLeave, onAdd }: { over: string; form: Form; room: number; onLeave: () => void; onAdd: (schedules: IntakeSchedule[]) => void }) {
  const { t } = useTranslation();
  const format = useFormat();
  const colors = useColors();
  const [answers, setAnswers] = useState(() => firstAnswers(form));
  const answer = (change: Partial<IntakeAnswers>) => setAnswers({ ...answers, ...change });
  const { moment, mode, count, cycle, byDay, interval, first, duration } = answers;
  const [selected, setSelected] = useState<number | null>(null);
  const { schedules, start, ended } = schedulesFrom(answers);
  const week = weekDays(today());

  const tablets = (value: number, label: string, onChange: (value: number) => void, min = stepOf(form)) =>
    <Stepper label={label} value={value} text={value ? format.tablets(value) : "–"} step={stepOf(form)} min={min} max={99} parse={parseTablets} onChange={onChange} />;
  const same = <Row title={format.unit(form)} right={tablets(count, format.unit(form), (next) => answer({ count: next }))} />;
  const setDay = (index: number, value: number) => answer({ byDay: byDay.map((x, i) => (i === index ? value : x)) });

  return (
    <Screen
      title={t("intake_editor.add")}
      over={over}
      leave="close"
      onLeave={onLeave}
      footer={<Button disabled={schedules.length === 0 || schedules.length > room || !ended} onPress={() => onAdd(schedules)}>{t("intake_add.submit", { count: Math.max(1, schedules.length) })}</Button>}
    >
      <Card soft><IntakeSummary schedules={schedules} form={form} icons /></Card>
      <Label>{t("intake_add.moment")}</Label>
      <Chips columns={2} label={t("intake_add.moment")} value={moment} onChange={(id) => answer({ moment: id })} options={moments.map(({ id, icon }) => ({ id, icon, color: colors[id], label: t(id) }))} />
      <Label>{t("intake_add.which_days")}</Label>
      <Chips columns={2} label={t("intake_add.which_days")} value={mode} onChange={(id) => answer({ mode: id })} options={intakeModes.map((id) => ({ id, label: t(`intake_add.mode_${id}`) }))} />
      <Label>{t("intake_add.how_many")}</Label>
      {mode === "daily" && <Group>{same}</Group>}
      {mode === "alternating" && (
        <Group>
          {cycle.map((value, i) => {
            const label = t(`intake_add.nth_${moment}`, { nth: format.nth(i + 1) });
            const when = i === 0 ? t("intake_add.today") : i === 1 ? t("intake_add.tomorrow") : format.fullDay(addDays(today(), i));
            return <Row key={i} title={label} text={i === cycle.length - 1 ? t("intake_add.then_again", { day: when }) : when} right={tablets(value, label, (next) => answer({ cycle: cycle.map((x, j) => (j === i ? next : x)) }), 0)} />;
          })}
          {cycle.length < maxCycle && <Row title={t(`intake_add.add_${moment}`)} color={colors.primary} left={<Plus size={20} color={colors.primary} strokeWidth={2.4} />} onPress={() => answer({ cycle: [...cycle, usualCount(form)] })} />}
          {cycle.length > 2 && <Row title={t("intake_add.remove_last")} color={colors.danger.text} onPress={() => answer({ cycle: cycle.slice(0, -1) })} />}
        </Group>
      )}
      {mode === "weekdays" && (
        <Card>
          <View style={styles.days}>
            {week.map((d, i) => {
              const on = byDay[i] > 0;
              return (
                <Pressable
                  key={d}
                  accessibilityRole="button"
                  accessibilityLabel={`${format.longWeekday(d)} : ${on ? format.quantity(byDay[i], form) : "–"}`}
                  accessibilityState={{ selected: on }}
                  // A first touch takes the day in; the stepper below then changes it.
                  onPress={() => { setSelected(i); if (!on) setDay(i, usualCount(form)); }}
                  style={[styles.day, { backgroundColor: on ? colors.soft.background : colors.neutral.background, borderColor: selected === i ? colors.primary : "transparent" }]}
                >
                  <Text size={12} color={on ? colors.soft.text : colors.muted} maxFontSizeMultiplier={1.2}>{format.weekday(d)}</Text>
                  <Text size={18} weight="strong" color={on ? colors.soft.text : colors.muted} maxFontSizeMultiplier={1.2}>{on ? format.tablets(byDay[i]) : "–"}</Text>
                </Pressable>
              );
            })}
          </View>
          {selected !== null && (
            <View style={styles.chosen}>
              <Text style={styles.fill}>{format.longWeekday(week[selected])}</Text>
              {tablets(byDay[selected], format.longWeekday(week[selected]), (next) => setDay(selected, next), 0)}
            </View>
          )}
        </Card>
      )}
      {mode === "every" && (
        <Group>
          {same}
          <Row title={t("intake_add.between")} right={<Stepper label={t("intake_add.between")} value={interval} text={String(interval)} min={2} max={365} onChange={(next) => answer({ interval: next })} />} />
          <DayRow label={t("intake_editor.first")} value={first} onChange={(day) => answer({ first: day })} />
        </Group>
      )}
      <Label>{t("intake_add.how_long")}</Label>
      <DurationChoice value={duration} first={start} onChange={(next) => answer({ duration: next })} />
      {schedules.length > 0 && <ComingWeek single schedules={schedules} />}
      {schedules.length > room && <Text accessibilityRole="alert" size={15} color={colors.danger.text}>{t("intake_add.too_many")}</Text>}
    </Screen>
  );
}

const styles = StyleSheet.create({
  days: { flexDirection: "row", gap: 6 },
  day: { flex: 1, minHeight: 60, borderRadius: isIos ? 12 : 10, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  chosen: { flexDirection: "row", alignItems: "center" },
  fill: { flex: 1 },
});
