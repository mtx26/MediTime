import { type Day, dayIn, type Form, leftEmpty, pillboxSteps, shortAfterFilling, today, weekDays } from "@meditime/client";
import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ArrowLeft, ArrowRight, Check, Pill, X } from "lucide-react-native";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { mutations, queries, useAction } from "../client";
import { useFormat } from "../i18n";
import { shape, useColors } from "../theme";
import { Button } from "../ui/Button";
import { StockBar } from "../ui/controls";
import { Group } from "../ui/Group";
import { PillIcons } from "../ui/PillIcons";
import { Screen } from "../ui/Screen";
import { Skeleton, useSkeleton, Waiting } from "../ui/skeleton";
import { Failure, Message } from "../ui/states";
import { Text } from "../ui/Text";
import { toast } from "../ui/Toasts";
import { useFillingActivity } from "../widgets/activities";
import { useRefill } from "./stock";

type Calendar = { id: string; name: string; role: string; stockDecrement: "daily" | "pillbox" };

/** Fills the real pillbox: one medicine at a time, the seven boxes in front of the person, phone on its side. */
export default function Pillbox() {
  const { calendarId, week, medicine } = useLocalSearchParams<{ calendarId: string; week?: string; medicine?: string }>();
  const router = useRouter();
  const leave = (page = "") => (router.canGoBack() ? router.back() : router.replace(`/calendar/${calendarId}${page}`));
  return medicine ? <Completion calendarId={calendarId} medicineId={medicine} onLeave={() => leave("/boxes")} /> : <Week calendarId={calendarId} week={week} onLeave={() => leave()} />;
}

function Week({ calendarId, week, onLeave: leave }: { calendarId: string; week?: string; onLeave: () => void }) {
  const { t } = useTranslation();
  const format = useFormat();
  const [step, setStep] = useState(0);
  const days = weekDays(dayIn(week) ?? today());
  const calendar = useQuery(queries.calendar(calendarId));
  const schedule = useQuery(queries.schedule(calendarId, days[0]));

  const failed = [calendar, schedule].find((query) => query.isError && !query.data);
  if (failed) return <Screen center leave="close" onLeave={leave}><Failure error={failed.error} onRetry={() => { void calendar.refetch(); void schedule.refetch(); }} /></Screen>;
  if (!calendar.data || !schedule.data) return <Skeleton><Week calendarId={calendarId} week={week} onLeave={leave} /></Skeleton>;
  const steps = pillboxSteps(schedule.data.intakes);
  if (steps.length === 0) return <Screen center leave="close" onLeave={leave}><Message icon={Pill} title={t("pillbox.empty")} actions={<Button onPress={leave}>{t("pillbox.back")}</Button>}>{format.week(days[0], days[6])}</Message></Screen>;
  // Someone may remove a medicine while the pillbox is being filled.
  if (step >= steps.length) return <Finish calendar={calendar.data} days={days} onLeave={leave} onAgain={() => setStep(0)} />;
  return <Step {...steps[step]} days={days} step={step} count={steps.length} tablets={steps[step].count} onMove={(by) => setStep(step + by)} onLeave={leave} calendar={calendar.data} />;
}

/** The last pillbox was filled without enough of a medicine, bought since: only the boxes left empty. */
function Completion({ calendarId, medicineId, onLeave }: { calendarId: string; medicineId: string; onLeave: () => void }) {
  const { t } = useTranslation();
  const format = useFormat();
  const [step, setStep] = useState(0);
  const { refill, busy } = useRefill(calendarId);
  const calendar = useQuery(queries.calendar(calendarId));
  const medicines = useQuery(queries.medicines(calendarId));
  const history = useQuery(queries.pillboxHistory(calendarId));
  const days = weekDays(history.data?.[0]?.weekStart ?? today());
  const schedule = useQuery({ ...queries.schedule(calendarId, days[0]), enabled: !!history.data });
  const all = [calendar, medicines, history, schedule];
  const failed = all.find((query) => query.isError && !query.data);
  if (failed) return <Screen center leave="close" onLeave={onLeave}><Failure error={failed.error} onRetry={() => all.forEach((query) => void query.refetch())} /></Screen>;
  if (!calendar.data || !medicines.data || !history.data || !schedule.data) return <Skeleton><Week calendarId={calendarId} onLeave={onLeave} /></Skeleton>;

  const medicine = medicines.data.find((m) => m.id === medicineId);
  const missing = medicine && history.data.length > 0 ? Math.max(0, -medicine.stock) : 0;
  const steps = pillboxSteps(leftEmpty(schedule.data.intakes.filter((i) => i.medicineId === medicineId), missing));
  if (!medicine || steps.length === 0) return <Screen center leave="close" onLeave={onLeave}><Message icon={Pill} title={t("pillbox.empty")} actions={<Button onPress={onLeave}>{t("back")}</Button>}>{format.week(days[0], days[6])}</Message></Screen>;
  if (step < steps.length) return <Step {...steps[step]} note={t("pillbox.missing_ones", { tablets: format.amount(missing, medicine.form) })} days={days} step={step} count={steps.length} tablets={steps[step].count} onMove={(by) => setStep(step + by)} onLeave={onLeave} calendar={calendar.data} />;
  return (
    <Screen center>
      <Text accessibilityRole="header" size={28} weight="bold" center>{t("pillbox.completed")}</Text>
      <Text size={16} muted center>{t("pillbox.completed_text")}</Text>
      {calendar.data.role !== "viewer" && <Button icon={Check} disabled={busy} onPress={() => { refill(medicine); onLeave(); }}>{t("medicine_list.refill")}</Button>}
      <Button kind="text" small onPress={() => setStep(0)}>{t("pillbox.again")}</Button>
      <Button kind="text" small onPress={onLeave}>{t("pillbox.leave")}</Button>
    </Screen>
  );
}

/** The pillbox being filled, on a locked iPhone. */
function Filling({ moment, name, days, tablets, step, count, calendar }: { moment: keyof typeof banners; name: string; days: Day[]; tablets: (day: Day) => number; step: number; count: number; calendar: Calendar }) {
  const { t } = useTranslation();
  const format = useFormat();
  const settings = useQuery(queries.settings());
  // Its name waits for the setting that may hide it.
  useFillingActivity({
    title: settings.data?.hideNames === false ? name : t("pillbox.title"), text: `${t(moment)}, ${calendar.name}`,
    progress: t("pillbox.step", { step: step + 1, count }), short: `${step + 1}/${count}`,
    days: days.map((day) => ({ letter: format.weekdayLetter(day), count: tablets(day) > 0 ? format.amount(tablets(day)) : undefined })),
  }, `/calendar/${calendar.id}`);
  return null;
}

/** White is written on them in both themes. */
const banners = { morning: "#DC2626", noon: "#15803D", afternoon: "#C2410C", evening: "#2563EB", bedtime: "#7C3AED" };

function Step({ moment, name, form, doseMg, note, days, tablets, step, count, onMove, onLeave, calendar }: {
  moment: keyof typeof banners; name: string; form: Form; doseMg: number | null; /** After the name. */ note?: string; days: Day[]; tablets: (day: Day) => number; step: number; count: number; onMove: (by: number) => void; onLeave: () => void; calendar: Calendar;
}) {
  const { t } = useTranslation();
  const format = useFormat();
  const colors = useColors();
  const skeleton = useSkeleton();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  // Upright (a tablet, or a phone that refuses to turn), seven boxes in a row would be tiny.
  const columns = width > height ? 7 : 4;
  const side = { left: Math.max(insets.left, 16), right: Math.max(insets.right, 16) };
  const inner = Math.min(width - side.left - side.right, 1100);
  const box = Math.floor(Math.min((inner - (columns - 1) * 12) / columns, columns === 7 ? height * 0.42 : 200));
  return (
    <View style={[styles.page, { backgroundColor: colors.background }]}>
      {!skeleton && <Filling moment={moment} name={name} days={days} tablets={tablets} step={step} count={count} calendar={calendar} />}
      <View style={{ backgroundColor: skeleton ? colors.bar : banners[moment], paddingTop: insets.top }}><Text size={18} weight="strong" color="#FFFFFF" center maxFontSizeMultiplier={1.3} style={styles.moment}>{t(moment)}</Text></View>
      <View style={[styles.name, { paddingLeft: side.left, paddingRight: side.right }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={t("pillbox.leave")} onPress={onLeave} style={styles.close}><X size={24} color="#FFFFFF" strokeWidth={2.2} /></Pressable>
        <Text accessibilityRole="header" accessibilityLiveRegion="polite" size={20} weight="strong" color="#FFFFFF" center maxFontSizeMultiplier={1.4} style={styles.fill}>{name}{doseMg !== null && ` (${format.dose(doseMg)})`}{note && `, ${note}`}</Text>
        <View style={styles.close} />
      </View>
      <Waiting style={styles.page}>
        <ScrollView contentContainerStyle={[styles.days, { paddingLeft: side.left, paddingRight: side.right }]}>
          <View style={[styles.grid, { width: columns * box + (columns - 1) * 12 }]}>
            {days.map((day) => {
              const now = day === today(), amount = tablets(day);
              return (
                <View key={day} accessible accessibilityLabel={`${format.fullDay(day)} : ${amount ? format.quantity(amount, form) : t("intakes.nothing")}`} style={{ width: box }}>
                  <Text size={16} weight="strong" color={now ? colors.primary : undefined} center maxFontSizeMultiplier={1.2}>{format.weekday(day)}</Text>
                  <Text size={13} muted center maxFontSizeMultiplier={1.2}>{format.numericDay(day)}</Text>
                  <View style={[styles.box, { height: box, backgroundColor: colors.card, borderColor: now ? colors.primary : colors.separator, borderWidth: now ? 2 : 1 }]}>{amount > 0 && <PillIcons count={amount} form={form} />}</View>
                </View>
              );
            })}
          </View>
        </ScrollView>
        <View style={[styles.nav, { paddingLeft: side.left, paddingRight: side.right, paddingBottom: Math.max(insets.bottom, 12) }]}>
          <Button kind="glass" small icon={ArrowLeft} disabled={step === 0} style={styles.move} onPress={() => onMove(-1)}>{t("pillbox.previous")}</Button>
          <Text size={15} muted center style={styles.shrink}>{t("pillbox.step", { step: step + 1, count })}</Text>
          <Button small iconAfter={ArrowRight} style={styles.move} onPress={() => onMove(1)}>{t("pillbox.next")}</Button>
        </View>
      </Waiting>
    </View>
  );
}

/** After the last medicine: what will run short, and the tablets leave the stock once this is confirmed. */
function Finish({ calendar, days, onLeave, onAgain }: { calendar: Calendar; days: Day[]; onLeave: () => void; onAgain: () => void }) {
  const { t } = useTranslation();
  const format = useFormat();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const counted = calendar.stockDecrement === "pillbox";
  const pillbox = useQuery({ ...queries.pillbox(calendar.id, days[0]), enabled: counted });
  const medicines = useQuery({ ...queries.medicines(calendar.id), enabled: counted });
  const fill = useAction(mutations.fillPillbox(calendar.id));
  const restore = useAction(mutations.restorePillbox(calendar.id));
  const failed = [pillbox, medicines].find((query) => query.isError && !query.data);
  if (failed) return <Screen center leave="close" onLeave={onLeave}><Failure error={failed.error} onRetry={() => { void pillbox.refetch(); void medicines.refetch(); }} /></Screen>;
  if (counted && (!pillbox.data || !medicines.data)) return <Skeleton><Finish calendar={{ ...calendar, stockDecrement: "daily" }} days={days} onLeave={onLeave} onAgain={onAgain} /></Skeleton>;

  const done = pillbox.data?.fill;
  const mayFill = counted && !done && calendar.role !== "viewer";
  const short = mayFill ? shortAfterFilling(pillbox.data!.medicines, medicines.data!, days[0]) : [];
  const validate = () => void fill.mutateAsync(days[0]).then(({ fill: { id } }) => {
    toast(t("pillbox.validated"), { label: t("cancel"), onPress: () => restore.mutate(id) });
    onLeave();
  }, () => undefined);
  const wide = width > height;
  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={[styles.finish, { flexDirection: wide ? "row" : "column", paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24, paddingLeft: Math.max(insets.left, 24), paddingRight: Math.max(insets.right, 24) }]}
    >
      <View style={[styles.outcome, wide && styles.fill]}>
        <Text accessibilityRole="header" size={28} weight="bold">{t("pillbox.finished")}</Text>
        <Text size={16} muted>
          {t("pillbox.for_week", { name: calendar.name, week: format.weekRange(days[0], days[6]) })}{" "}
          {done ? t("pillbox.already", { date: format.day(today(new Date(done.preparedAt))) })
            : short.length > 0 ? t("stock_alert_line.several", { count: short.length })
            : mayFill ? t("pillbox.enough") : ""}
        </Text>
        {mayFill ? <Button icon={Check} busy={fill.isPending} onPress={validate}>{t("pillbox.validate")}</Button> : <Button onPress={onLeave}>{t("pillbox.back")}</Button>}
        <Button kind="text" small onPress={onAgain}>{t("pillbox.again")}</Button>
        {mayFill && <Button kind="text" small onPress={onLeave}>{t("pillbox.leave")}</Button>}
      </View>
      {short.length > 0 && (
        <View style={wide ? styles.fill : styles.outcome}>
          <Group>
            {short.map((medicine) => (
              <View key={medicine.id} style={styles.short}>
                <View style={styles.line}>
                  <Text size={shape.title - 1} weight="strong" style={styles.shrink}>{medicine.name}</Text>
                  <Text size={14} weight="strong" color={medicine.left < 0 ? colors.danger.text : colors.warning.text}>
                    {medicine.left < 0 ? t("medicine_list.missing", { quantity: format.quantity(-medicine.left, medicine.form) }) : t("pillbox.left", { count: Math.ceil(medicine.left), tablets: format.amount(medicine.left, medicine.form) })}
                  </Text>
                </View>
                <StockBar share={medicine.left / medicine.box} low />
                <Text size={14} muted>{t(medicine.left < 0 ? "pillbox.short_from" : "shopping.enough_until", { date: format.day(medicine.day) })}</Text>
              </View>
            ))}
          </Group>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  fill: { flex: 1 },
  shrink: { flexShrink: 1 },
  moment: { paddingVertical: 5 },
  name: { flexDirection: "row", alignItems: "center", backgroundColor: "#111111" },
  close: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  days: { flexGrow: 1, alignItems: "center", justifyContent: "center", paddingVertical: 12 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12, justifyContent: "center" },
  box: { marginTop: 6, borderRadius: 16, padding: 6, alignItems: "center", justifyContent: "center" },
  nav: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, paddingTop: 6 },
  move: { alignSelf: "auto", minWidth: 130 },
  finish: { flexGrow: 1, alignItems: "center", justifyContent: "center", gap: 28 },
  outcome: { alignSelf: "stretch", gap: 12 },
  short: { padding: 16, gap: 8 },
  line: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", columnGap: 12 },
});
