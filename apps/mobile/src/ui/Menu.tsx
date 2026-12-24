import type { LucideIcon } from "lucide-react-native";
import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { Modal, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { isIos, useColors } from "../theme";
import { Text } from "./Text";

export type MenuItem = { icon: LucideIcon; label: string; danger?: boolean; onPress: () => void };

/** What the round button at the top right opens. Each group is set apart by a line. */
export function Menu({ groups, visible, onClose }: { groups: MenuItem[][]; visible: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const colors = useColors();
  const { top } = useSafeAreaInsets();
  const chosen = useRef<(() => void) | null>(null);
  const run = () => { const action = chosen.current; chosen.current = null; action?.(); };
  const choose = (item: MenuItem) => {
    chosen.current = item.onPress;
    onClose();
    // An iPhone shows nothing new over a window that is still closing.
    if (Platform.OS !== "ios") run();
  };
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} onDismiss={Platform.OS === "ios" ? run : undefined} statusBarTranslucent navigationBarTranslucent>
      <Pressable accessibilityRole="button" accessibilityLabel={t("cancel")} onPress={onClose} style={[StyleSheet.absoluteFill, styles.veil]} />
      <View accessibilityViewIsModal style={[styles.menu, { top: top + 54, backgroundColor: colors.card, borderRadius: isIos ? 26 : 16 }]}>
        <ScrollView bounces={false} contentContainerStyle={styles.list}>
          {groups.filter((group) => group.length > 0).map((group, index) => (
            <View key={index}>
              {index > 0 && <View style={[styles.rule, { backgroundColor: colors.separator }]} />}
              {group.map((item) => (
                <Pressable key={item.label} accessibilityRole="menuitem" onPress={() => choose(item)} android_ripple={{ color: "rgba(0,0,0,0.08)" }} style={({ pressed }) => [styles.item, pressed && isIos && { opacity: 0.55 }]}>
                  <item.icon size={20} color={item.danger ? colors.danger.text : colors.text} strokeWidth={2} />
                  <Text size={17} color={item.danger ? colors.danger.text : undefined} style={styles.label}>{item.label}</Text>
                </Pressable>
              ))}
            </View>
          ))}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  veil: { backgroundColor: "rgba(0,0,0,0.32)" },
  menu: { position: "absolute", right: 16, width: 292, maxWidth: "88%", maxHeight: "82%", overflow: "hidden", boxShadow: "0 16px 44px rgba(0,0,0,0.24)" },
  list: { paddingVertical: 8 },
  rule: { height: 1, marginVertical: 5 },
  item: { flexDirection: "row", alignItems: "center", gap: 14, minHeight: 46, paddingHorizontal: 16, paddingVertical: 8 },
  label: { flex: 1 },
});
