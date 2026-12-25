import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Modal, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { storage } from "../storage";
import { Text } from "./Text";

/** What is shown, in order: the first on the list of calendars, the others in a calendar. */
const steps = ["card", "boxes", "pillbox", "share", "more"] as const;
const key = "tour";
const blue = "#0B57D0", white = "#FFFFFF";
const save = (step: number) => storage.set(key, step >= steps.length ? "done" : String(step)).catch(() => undefined);

/** Pages stay open under the others: those that show the visit are told when it starts again. */
const restarted = new Set<() => void>();
export const restartTour = () => save(0).then(() => restarted.forEach((tell) => tell()));

/** Where the bubble points: a place of the window, and which way. */
export type TourTarget = { x: number; y: number; above?: boolean };

/**
 * A short visit, once on each phone. It goes on where it was left. `target` is what the
 * bubble shows, null while it is not on the page; `onNext` leads from the list to a calendar.
 */
export function Tour({ page, target, onNext }: { page: "list" | "calendar"; target: TourTarget | null; onNext?: () => void }) {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const [step, setStep] = useState<number | null>(null);
  useEffect(() => {
    const read = () => void storage.get(key).then((saved) => {
      const at = saved === "done" ? steps.length : Math.min(steps.length, Number(saved) || 0);
      // Someone who opened a card by themselves has understood it.
      setStep(page === "calendar" ? Math.max(1, at) : at);
    }, () => undefined);
    read();
    restarted.add(read);
    return () => void restarted.delete(read);
  }, [page]);
  if (step === null || step >= steps.length || (step === 0) !== (page === "list") || !target) return null;
  const go = (to: number) => {
    void save(to);
    setStep(to);
    if (to === 1) onNext?.();
  };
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
        <Text accessibilityRole="header" size={20} weight="strong" color={white}>{t(`visit.${steps[step]}`)}</Text>
        <Text size={16} color={white}>{t(`visit.${steps[step]}_text`)}</Text>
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
