import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Modal, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { mutations, queries } from "../client";
import { storage } from "../storage";
import { Text } from "./Text";

type Page = "list" | "calendar";
/** What is shown, in order, and on which page: the list of calendars with its tabs, then a calendar. */
const steps = [
  { id: "card", page: "list" }, { id: "shared", page: "list" }, { id: "bell", page: "list" }, { id: "account", page: "list" },
  { id: "boxes", page: "calendar" }, { id: "pillbox", page: "calendar" }, { id: "share", page: "calendar" }, { id: "more", page: "calendar" },
] as const satisfies { id: string; page: Page }[];
type StepId = (typeof steps)[number]["id"];
const firstOf = (page: Page) => steps.findIndex((step) => step.page === page);
// Where this phone was in the visit. Whether the visit is over is kept with the account.
const key = "tour";
const blue = "#0B57D0", white = "#FFFFFF";
const save = (step: number) => storage.set(key, String(step)).catch(() => undefined);

/** Pages stay open under the others: those that show the visit are told when it starts again. */
const restarted = new Set<() => void>();
/** Starts the visit again, on every device of the account. */
export function useRestartTour() {
  const { mutateAsync } = useMutation(mutations.updateSettings());
  return () => save(0).then(() => mutateAsync({ tourDone: false })).then(() => restarted.forEach((tell) => tell()));
}

/** Where the bubble points: a place of the window, and which way. */
export type TourTarget = { x: number; y: number; above?: boolean };

/**
 * A visit of the application, once for an account. It goes on where it was left. `targets` are what the
 * bubbles show: undefined while not measured yet, null when this screen does not have it;
 * `onCalendar` leads from the list to a calendar.
 */
export function Tour({ page, targets, onCalendar }: { page: Page; targets: Partial<Record<StepId, TourTarget | null>>; onCalendar?: () => void }) {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const settings = useQuery(queries.settings());
  const { mutate } = useMutation(mutations.updateSettings());
  const [step, setStep] = useState<number | null>(null);
  useEffect(() => {
    const read = () => void storage.get(key).then((saved) => {
      const at = Math.min(steps.length - 1, Number(saved) || 0);
      // Someone who opened a calendar by themselves has understood its card.
      setStep(page === "calendar" ? Math.max(firstOf("calendar"), at) : at);
    }, () => undefined);
    read();
    restarted.add(read);
    return () => void restarted.delete(read);
  }, [page]);
  const here = settings.data?.tourDone === false && step !== null && step < steps.length && steps[step].page === page;
  const target = here ? targets[steps[step].id] : undefined;
  const go = (to: number) => {
    if (to >= steps.length) { void save(0); mutate({ tourDone: true }); } else void save(to);
    setStep(to);
    if (steps[to]?.page === "calendar" && page === "list") onCalendar?.();
  };
  // What this screen does not have is passed over.
  useEffect(() => { if (here && target === null) go(step + 1); });
  if (!here || !target) return null;
  const end = () => go(steps.length);
  const last = step === steps.length - 1;
  const side = 16, bubble = Math.min(width - 2 * side, 360);
  const left = Math.min(Math.max(target.x - bubble / 2, side), width - side - bubble);
  return (
    <Modal visible transparent animationType="fade" onRequestClose={end} statusBarTranslucent navigationBarTranslucent>
      <View style={[StyleSheet.absoluteFill, styles.veil]} />
      <View accessibilityViewIsModal style={[styles.bubble, { left, width: bubble }, target.above ? { bottom: target.y } : { top: target.y }]}>
        <View style={[styles.arrow, { left: Math.min(Math.max(target.x - left - 9, 18), bubble - 36) }, target.above ? { bottom: -8 } : { top: -8 }]} />
        <Text size={14} color={white} style={styles.count}>{t("visit.step", { step: step + 1, count: steps.length })}</Text>
        <Text accessibilityRole="header" size={20} weight="strong" color={white}>{t(`visit.${steps[step].id}`)}</Text>
        <Text size={16} color={white}>{t(`visit.${steps[step].id}_text`)}</Text>
        <View style={styles.buttons}>
          {last ? <View /> : <Pressable accessibilityRole="button" onPress={end} hitSlop={8} style={styles.skip}><Text size={16} color={white}>{t("visit.skip")}</Text></Pressable>}
          <Pressable accessibilityRole="button" onPress={() => go(step + 1)} style={styles.next}><Text size={16} weight="semibold" color={blue}>{t(last ? "visit.done" : "visit.next")}</Text></Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  veil: { backgroundColor: "rgba(0,0,0,0.18)" },
  bubble: { position: "absolute", padding: 20, gap: 4, borderRadius: 24, backgroundColor: blue, boxShadow: "0 16px 40px rgba(0,0,0,0.3)" },
  arrow: { position: "absolute", width: 18, height: 18, backgroundColor: blue, transform: [{ rotate: "45deg" }] },
  count: { opacity: 0.85 },
  buttons: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 10 },
  skip: { minHeight: 44, justifyContent: "center", paddingHorizontal: 4 },
  next: { minHeight: 44, justifyContent: "center", paddingHorizontal: 22, borderRadius: 22, backgroundColor: white },
});
