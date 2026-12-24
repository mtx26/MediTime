import { useEffect, useState } from "react";
import { AccessibilityInfo, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useColors } from "../theme";
import { Text } from "./Text";

type Toast = { text: string; action?: { label: string; onPress: () => void } };
let show: (toast: Toast) => void = () => undefined;

/** A sentence at the bottom of the screen for a few seconds, from anywhere. */
export function toast(text: string, action?: Toast["action"]) {
  show({ text, action });
  AccessibilityInfo.announceForAccessibility(text);
}

export function Toasts() {
  const colors = useColors();
  const { bottom } = useSafeAreaInsets();
  const [current, setCurrent] = useState<Toast | null>(null);
  useEffect(() => { show = setCurrent; return () => { show = () => undefined; }; }, []);
  useEffect(() => {
    if (!current) return;
    // Longer when there is something to touch.
    const timer = setTimeout(() => setCurrent(null), current.action ? 7000 : 4000);
    return () => clearTimeout(timer);
  }, [current]);
  if (!current) return null;
  return (
    <View pointerEvents="box-none" style={[styles.place, { bottom: bottom + 92 }]}>
      <Pressable accessibilityRole="alert" onPress={() => setCurrent(null)} style={[styles.toast, { backgroundColor: colors.text }]}>
        <Text size={15} color={colors.background} style={styles.text}>{current.text}</Text>
        {current.action && (
          <Pressable accessibilityRole="button" hitSlop={12} onPress={() => { current.action?.onPress(); setCurrent(null); }}>
            <Text size={15} weight="strong" color={colors.background} style={styles.action}>{current.action.label}</Text>
          </Pressable>
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  place: { position: "absolute", left: 16, right: 16, alignItems: "center" },
  toast: { flexDirection: "row", alignItems: "center", gap: 16, maxWidth: 520, minHeight: 48, paddingHorizontal: 18, paddingVertical: 12, borderRadius: 16, boxShadow: "0 8px 24px rgba(0,0,0,0.2)" },
  text: { flexShrink: 1 },
  action: { textDecorationLine: "underline" },
});
