import type { ComponentProps, ReactNode } from "react";
import { StyleSheet, TextInput, type TextInputProps, View } from "react-native";
import { isIos, useColors } from "../theme";
import { Group } from "./Group";
import { useSkeleton } from "./skeleton";
import { Text } from "./Text";

type Props = Omit<TextInputProps, "style"> & { label: string; suffix?: string; ref?: ComponentProps<typeof TextInput>["ref"] };

/** One line to fill in: a row to put in a `Group` on iPhone, a filled field on Android. */
export function Field({ label, suffix, ...input }: Props) {
  const colors = useColors();
  const skeleton = useSkeleton();
  // Never a real field in a skeleton: it could take the keyboard.
  const box = skeleton ? <View style={[styles.input, styles.waiting]}><Text size={16}>{input.value || " "}</Text></View> : (
    <TextInput
      accessibilityLabel={label}
      placeholderTextColor={colors.outline}
      selectionColor={colors.primary}
      {...input}
      style={[styles.input, { color: isIos ? colors.muted : colors.text, textAlign: isIos ? "right" : "left" }]}
    />
  );
  if (isIos) {
    return (
      <View style={styles.row}>
        <Text size={16}>{label}</Text>
        {box}
        {!!suffix && <Text size={16} muted>{suffix}</Text>}
      </View>
    );
  }
  return (
    <View style={[styles.filled, { backgroundColor: colors.field, borderBottomColor: colors.muted }]}>
      <View style={styles.fill}>
        <Text size={12} muted>{label}</Text>
        {box}
      </View>
      {!!suffix && <Text size={14} muted>{suffix}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52, paddingHorizontal: 16 },
  filled: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 56, paddingHorizontal: 16, paddingVertical: 6, borderTopLeftRadius: 4, borderTopRightRadius: 4, borderBottomWidth: 1 },
  fill: { flex: 1 },
  input: { flex: isIos ? 1 : undefined, minWidth: 0, padding: 0, paddingVertical: isIos ? 14 : 0, fontSize: 16 },
  waiting: { alignItems: isIos ? "flex-end" : "flex-start" },
});

/** Fields that go together: one surface on iPhone, one below the other on Android. */
export function Fields({ children }: { children: ReactNode }) {
  return isIos ? <Group>{children}</Group> : <View style={{ gap: 12 }}>{children}</View>;
}
