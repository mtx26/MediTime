import { errorStatus } from "@meditime/client";
import { type LucideIcon, SearchX, Undo2, WifiOff } from "lucide-react-native";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import { Button } from "./Button";
import { Group, Row, Tile, type ToneName } from "./Group";
import { Skeleton } from "./skeleton";
import { Text } from "./Text";

/** One message in the middle of the page, and what to do about it. For a `center` screen. */
export function Message({ icon, tone, title, children, actions }: { icon: LucideIcon; tone?: ToneName; title: string; children?: ReactNode; actions?: ReactNode }) {
  return (
    <>
      <Tile icon={icon} tone={tone} size={84} />
      <Text accessibilityRole="header" size={24} weight="bold" center>{title}</Text>
      {children && <Text size={16} muted center>{children}</Text>}
      {actions && <View style={styles.actions}>{actions}</View>}
    </>
  );
}

/** Gone, or never this person's to see. */
export function NotFound() {
  const { t } = useTranslation();
  return <Message icon={SearchX} tone="neutral" title={t("states.not_found_title")}>{t("states.not_found_text")}</Message>;
}

export function Failure({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const { t } = useTranslation();
  // The API answers 404 for what the person may not see: trying again would not help.
  if (errorStatus(error) === 404) return <NotFound />;
  return (
    <Message icon={WifiOff} tone="warning" title={t("states.offline_title")} actions={<Button icon={Undo2} onPress={onRetry}>{t("retry")}</Button>}>
      {t("states.offline_text")}
    </Message>
  );
}

/** The lines of a list that is being searched or worked out: only its answer tells what they are. */
export function LoadingRows() {
  return <Skeleton part><Group>{["Samplemed", "Placeholdine", "Fillerine"].map((name) => <Row key={name} title={name} text="500 mg" />)}</Group></Skeleton>;
}

const styles = StyleSheet.create({
  actions: { alignSelf: "stretch", gap: 12, marginTop: 6 },
});
