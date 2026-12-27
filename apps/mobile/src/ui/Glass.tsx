import { GlassView, isGlassEffectAPIAvailable } from "expo-glass-effect";
import type { ReactNode } from "react";
import { StyleSheet, View, type ViewStyle } from "react-native";
import { isIos, useTheme } from "../theme";
import { useSkeleton } from "./skeleton";

const liquid = isIos && isGlassEffectAPIAvailable();

/** Liquid Glass where the iPhone has it, a light surface everywhere else. */
export function Glass({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  const { colors, dark } = useTheme();
  const skeleton = useSkeleton();
  if (liquid && !skeleton) return <GlassView isInteractive colorScheme={dark ? "dark" : "light"} style={style}>{children}</GlassView>;
  return (
    <View style={[{ backgroundColor: colors.glass, borderWidth: isIos ? StyleSheet.hairlineWidth : 1, borderColor: colors.glassBorder }, isIos && !skeleton && styles.shadow, style]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({ shadow: { boxShadow: "0 6px 20px rgba(0,0,0,0.10)" } });
