import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { isIos, useColors } from "../theme";
import { Text } from "./Text";

/** A short task over the page, from the bottom. Touching beside it closes it. */
export function Sheet({ title, text, visible, onClose, onDismiss, children }: { title: string; text?: string; visible: boolean; onClose: () => void; onDismiss?: () => void; children: ReactNode }) {
  const { t } = useTranslation();
  const colors = useColors();
  const { bottom } = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} onDismiss={onDismiss} statusBarTranslucent navigationBarTranslucent>
      <KeyboardAvoidingView behavior="padding" style={styles.page}>
        <Pressable accessibilityRole="button" accessibilityLabel={t("cancel")} onPress={onClose} style={[StyleSheet.absoluteFill, styles.veil]} />
        <View accessibilityViewIsModal style={[styles.sheet, { backgroundColor: colors.background, paddingBottom: Math.max(bottom, 12) + 12 }]}>
          <View style={[styles.handle, { backgroundColor: colors.outline }]} />
          <ScrollView keyboardShouldPersistTaps="handled" bounces={false} contentContainerStyle={styles.content}>
            <View style={styles.title}>
              <Text accessibilityRole="header" size={24} weight="bold">{title}</Text>
              {!!text && <Text size={15} muted>{text}</Text>}
            </View>
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, justifyContent: "flex-end" },
  veil: { backgroundColor: "rgba(0,0,0,0.42)" },
  sheet: { width: "100%", maxWidth: 640, maxHeight: "92%", alignSelf: "center", borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingTop: 10 },
  handle: { width: 36, height: 5, borderRadius: 3, alignSelf: "center", opacity: isIos ? 0.6 : 0.8 },
  content: { padding: 16, gap: 16 },
  title: { paddingHorizontal: 6 },
});
