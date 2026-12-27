import type { LucideIcon } from "lucide-react-native";
import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View, type ViewStyle } from "react-native";
import { isIos, shape, useColors } from "../theme";
import { Glass } from "./Glass";
import { useSkeleton } from "./skeleton";
import { Text } from "./Text";

type Props = {
  children: string;
  onPress: () => void;
  kind?: "primary" | "soft" | "glass" | "danger" | "text";
  icon?: LucideIcon;
  /** After the text: the arrow of a button that goes forward. */
  iconAfter?: LucideIcon;
  /** Anything drawn before the text that is not one of the icons: a brand's mark. */
  mark?: ReactNode;
  small?: boolean;
  busy?: boolean;
  disabled?: boolean;
  /** For a button that stays pressed. */
  selected?: boolean;
  /** When the text alone does not say what it acts on. */
  label?: string;
  style?: ViewStyle;
};

export function Button({ children, onPress, kind = "primary", icon: Icon, iconAfter: After, mark, small, busy, disabled, selected, label, style }: Props) {
  const colors = useColors();
  const skeleton = useSkeleton();
  const tone = {
    primary: { background: colors.primary, text: colors.onPrimary },
    soft: colors.soft,
    glass: { background: "transparent", text: isIos ? colors.text : colors.primary },
    danger: colors.danger,
    text: { background: "transparent", text: colors.primary },
  }[kind];
  const height = small ? 44 : shape.buttonHeight;
  const content = (
    <View style={[styles.content, { minHeight: height, paddingHorizontal: small ? 12 : 20 }]}>
      {busy ? <ActivityIndicator color={tone.text} /> : (
        <>
          {mark}
          {Icon && <Icon size={isIos ? 20 : 18} color={tone.text} strokeWidth={2.1} />}
          <Text size={small ? shape.buttonText - (isIos ? 2 : 0) : shape.buttonText} weight="semibold" color={tone.text} center style={styles.text}>{children}</Text>
          {After && <After size={isIos ? 20 : 18} color={tone.text} strokeWidth={2.1} />}
        </>
      )}
    </View>
  );
  const off = disabled || busy;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label ?? children}
      accessibilityState={{ disabled: off, busy, selected }}
      disabled={off}
      onPress={onPress}
      android_ripple={{ color: "rgba(0,0,0,0.12)" }}
      style={({ pressed }) => [
        styles.button,
        // Glass draws its own shadow, which clipping would cut.
        kind !== "glass" && { backgroundColor: tone.background, overflow: "hidden" },
        kind === "primary" && isIos && !small && !off && !skeleton && { overflow: "visible", boxShadow: "0 6px 18px rgba(0,122,255,0.28)" },
        { borderRadius: height / 2, opacity: disabled ? 0.45 : pressed && isIos ? 0.7 : 1 },
        style,
      ]}
    >
      {kind === "glass" ? <Glass style={{ borderRadius: height / 2 }}>{content}</Glass> : content}
    </Pressable>
  );
}

/** The round button of a header: back, close, more. */
export function IconButton({ icon: Icon, label, onPress, plain }: { icon: LucideIcon; label: string; onPress: () => void; plain?: boolean }) {
  const colors = useColors();
  const icon = <Icon size={isIos ? 22 : 24} color={plain ? colors.primary : colors.text} strokeWidth={isIos ? 2.2 : 2} />;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={4} android_ripple={{ color: "rgba(0,0,0,0.12)", borderless: true, radius: 24 }} style={({ pressed }) => pressed && isIos && { opacity: 0.6 }}>
      {isIos && !plain ? <Glass style={styles.round}>{icon}</Glass> : <View style={isIos ? styles.round : styles.roundAndroid}>{icon}</View>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { alignSelf: "stretch" },
  content: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 6 },
  text: { flexShrink: 1 },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  roundAndroid: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
});
