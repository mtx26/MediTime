import { productCode } from "@meditime/client";
import { CameraView, useCameraPermissions } from "expo-camera";
import * as Haptics from "expo-haptics";
import * as Linking from "expo-linking";
import { CameraOff, SearchX, Search, X } from "lucide-react-native";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Platform, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { queries, queryClient, useErrorText } from "../client";
import { Button } from "../ui/Button";
import { Screen } from "../ui/Screen";
import { Message } from "../ui/states";
import { Text } from "../ui/Text";

type Item = { name: string | null; dose: string | null; pharmaceuticalForm: string | null; fmdCode: string | null };
type State = { kind: "looking" } | { kind: "searching" | "unknown"; code: string } | { kind: "failed"; code: string; text: string };

/** Finds a medicine by the square code of its box. */
export function BoxScanner({ onLeave, onFound, onSearch, onByHand }: { onLeave: () => void; onFound: (item: Item) => void; onSearch?: () => void; onByHand: (code: string) => void }) {
  const { t } = useTranslation();
  const errorText = useErrorText();
  const insets = useSafeAreaInsets();
  const [permission, ask] = useCameraPermissions();
  const [state, setState] = useState<State>({ kind: "looking" });
  // The camera reports the same code many times before the page changes.
  const busy = useRef(false);

  const search = async (code: string) => {
    busy.current = true;
    setState({ kind: "searching", code });
    try {
      const item = (await queryClient.fetchQuery(queries.catalog(code))).find((found) => found.fmdCode === code);
      if (item) onFound(item);
      else setState({ kind: "unknown", code });
    } catch (error) { setState({ kind: "failed", code, text: errorText(error) }); }
  };
  const seen = (text: string) => {
    const code = busy.current ? null : productCode(text);
    if (!code) return;
    if (Platform.OS !== "web") void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    void search(code);
  };
  const again = () => { busy.current = false; setState({ kind: "looking" }); };
  const byName = onSearch && <Button kind="text" icon={Search} onPress={onSearch}>{t("scan.by_name")}</Button>;

  if (permission && !permission.granted) {
    return (
      <Screen center leave="close" onLeave={onLeave}>
        <Message
          icon={CameraOff}
          tone="neutral"
          title={t("scan.title")}
          actions={<>
            {permission.canAskAgain
              ? <Button onPress={() => void ask()}>{t("scan.allow")}</Button>
              : <Button onPress={() => void Linking.openSettings()}>{t("scan.open_settings")}</Button>}
            {byName}
          </>}
        >
          {t("scan.need_camera")}
        </Message>
      </Screen>
    );
  }
  if (state.kind === "unknown" || state.kind === "failed") {
    return (
      <Screen center leave="close" onLeave={onLeave}>
        <Message
          icon={SearchX}
          tone="warning"
          title={t("scan.title")}
          actions={<>
            {state.kind === "unknown" ? <Button onPress={() => onByHand(state.code)}>{t("scan.by_hand")}</Button> : <Button onPress={() => void search(state.code)}>{t("retry")}</Button>}
            <Button kind="soft" onPress={again}>{t("scan.again")}</Button>
            {byName}
          </>}
        >
          {state.kind === "failed" ? state.text : t("scan.unknown")}
        </Message>
      </Screen>
    );
  }
  return (
    <View style={styles.page}>
      {permission && <CameraView style={StyleSheet.absoluteFill} facing="back" barcodeScannerSettings={{ barcodeTypes: ["datamatrix"] }} onBarcodeScanned={({ data }) => seen(data)} />}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.veil]} />
      <View style={[styles.content, { paddingTop: insets.top + 6, paddingBottom: insets.bottom + 24 }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={t("cancel")} onPress={onLeave} style={styles.close}><X size={22} color="#F5F5F7" strokeWidth={2.2} /></Pressable>
        <Text accessibilityRole="header" size={24} weight="strong" color="#F5F5F7" center>{t("scan.aim")}</Text>
        <View style={styles.frame}>{state.kind === "searching" && <ActivityIndicator size="large" color="#F5F5F7" />}</View>
        <Text size={16} color="#D1D1D6" center>{t("scan.printed")}</Text>
        <View style={styles.bottom}>
          {onSearch && (
            <Pressable accessibilityRole="button" onPress={onSearch} style={styles.byName}>
              <Search size={20} color="#F5F5F7" strokeWidth={2.1} /><Text weight="semibold" color="#F5F5F7">{t("scan.by_name")}</Text>
            </Pressable>
          )}
        </View>
      </View>
    </View>
  );
}

/** Dark in both themes: it frames the picture of the camera. */
const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: "#17191E" },
  veil: { backgroundColor: "rgba(0,0,0,0.35)" },
  content: { flex: 1, paddingHorizontal: 24, gap: 24, width: "100%", maxWidth: 640, alignSelf: "center" },
  close: { width: 44, height: 44, marginLeft: -8, borderRadius: 22, backgroundColor: "#33363D", alignItems: "center", justifyContent: "center" },
  frame: { width: 240, height: 240, alignSelf: "center", borderRadius: 24, borderWidth: 5, borderColor: "#FEFEFE", alignItems: "center", justifyContent: "center" },
  bottom: { flex: 1, justifyContent: "flex-end" },
  byName: { minHeight: 50, borderRadius: 25, backgroundColor: "#33363D", flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center" },
});
