import { Image } from "expo-image";
import { X } from "lucide-react-native";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/** An image over the whole screen. Touching it enlarges it; iPhones also follow two fingers. */
export function ImageViewer({ uri, onClose }: { uri: string; onClose: () => void }) {
  const { t } = useTranslation();
  const { width, height } = useWindowDimensions();
  const { top } = useSafeAreaInsets();
  const [large, setLarge] = useState(false);
  const scale = large ? 2.5 : 1;
  return (
    <Modal visible animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent supportedOrientations={["portrait", "landscape"]}>
      <View style={styles.page}>
        {/* Android scrolls one way at a time: one view inside the other. */}
        <ScrollView maximumZoomScale={4} centerContent showsVerticalScrollIndicator={false}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <Pressable accessibilityRole="imagebutton" accessibilityLabel={t("prescription.yours")} onPress={() => setLarge(!large)}>
              <Image source={uri} cachePolicy="none" contentFit="contain" style={{ width: width * scale, height: height * scale }} />
            </Pressable>
          </ScrollView>
        </ScrollView>
        <Pressable accessibilityRole="button" accessibilityLabel={t("cancel")} onPress={onClose} style={[styles.close, { top: top + 6 }]}><X size={22} color="#F5F5F7" strokeWidth={2.2} /></Pressable>
      </View>
    </Modal>
  );
}

/** Dark in both themes: it frames a picture. */
const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: "#111111" },
  close: { position: "absolute", left: 16, width: 44, height: 44, borderRadius: 22, backgroundColor: "#33363D", alignItems: "center", justifyContent: "center" },
});
