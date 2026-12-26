import { ChevronRight, type LucideIcon } from "lucide-react-native";
import { Children, type ReactNode } from "react";
import { Image, Pressable, StyleSheet, View, type ViewStyle } from "react-native";
import { isIos, shape, useColors } from "../theme";
import { Text } from "./Text";

/** Rows on one surface, a thin line between them. */
export function Group({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  const colors = useColors();
  const rows = Children.toArray(children);
  if (rows.length === 0) return null;
  return (
    <View style={[{ backgroundColor: colors.card, borderRadius: shape.radius, overflow: "hidden" }, style]}>
      {rows.map((row, index) => (
        <View key={index}>
          {index > 0 && <View style={{ height: 1, marginHorizontal: 16, backgroundColor: colors.separator }} />}
          {row}
        </View>
      ))}
    </View>
  );
}

type RowProps = {
  title: string;
  text?: string;
  left?: ReactNode;
  right?: ReactNode;
  color?: string;
  bold?: boolean;
  height?: number;
  onPress?: () => void;
  onLongPress?: () => void;
  disabled?: boolean;
  /** Replaces the title and text read aloud. */
  label?: string;
  selected?: boolean;
  /** A box to tick, rather than a button. */
  role?: "checkbox";
  checked?: boolean;
  /** For a row that shows more under itself. */
  expanded?: boolean;
};

export function Row({ title, text, left, right, color, bold, height = 58, onPress, onLongPress, disabled, label, selected, expanded, role, checked }: RowProps) {
  const content = (
    <>
      {left}
      <View style={styles.texts}>
        <Text weight={bold ? "semibold" : "medium"} color={color}>{title}</Text>
        {!!text && <Text size={shape.text} muted>{text}</Text>}
      </View>
      {right}
    </>
  );
  const style = [styles.row, { minHeight: height }];
  if (!onPress && !onLongPress) return <View style={style}>{content}</View>;
  return (
    <Pressable
      accessibilityRole={role ?? "button"}
      accessibilityLabel={label}
      accessibilityState={{ disabled, selected, expanded, checked }}
      aria-checked={checked}
      aria-expanded={expanded}
      disabled={disabled}
      onPress={onPress}
      onLongPress={onLongPress}
      android_ripple={{ color: "rgba(0,0,0,0.08)" }}
      style={({ pressed }) => [style, pressed && isIos && { opacity: 0.55 }]}
    >
      {content}
    </Pressable>
  );
}

/** What a row is set to, and the arrow when touching it opens something. */
export function Value({ children, arrow = true }: { children?: string | number; arrow?: boolean }) {
  const colors = useColors();
  return (
    <View style={styles.value}>
      {children !== undefined && <Text size={shape.title - 1} muted numberOfLines={1} style={styles.shrink}>{children}</Text>}
      {arrow && <ChevronRight size={16} color={colors.muted} strokeWidth={2.4} />}
    </View>
  );
}

export type ToneName = "soft" | "warning" | "good" | "danger" | "neutral";
export function Tile({ icon: Icon, tone = "soft", size = 40 }: { icon: LucideIcon; tone?: ToneName; size?: number }) {
  const { background, text } = useColors()[tone];
  return (
    <View style={{ width: size, height: size, borderRadius: isIos ? size * 0.3 : size / 2, backgroundColor: background, alignItems: "center", justifyContent: "center" }}>
      <Icon size={size / 2} color={text} strokeWidth={2} />
    </View>
  );
}

/** Accounts opened from an e-mailed link have no name yet. */
export const nameOf = (person: { name?: string | null; email: string }) => person.name || person.email.split("@")[0];

export function Avatar({ person, size = 40 }: { person: { name?: string | null; email: string; image?: string | null }; size?: number }) {
  const { background, text } = useColors().soft;
  const initials = nameOf(person).split(/[\s._-]+/).slice(0, 2).map((word) => word.charAt(0).toUpperCase()).join("");
  return (
    <View aria-hidden style={{ width: size, height: size, borderRadius: size / 2, overflow: "hidden", backgroundColor: background, alignItems: "center", justifyContent: "center" }}>
      <Text size={Math.round(size * 0.37)} weight="semibold" color={text} maxFontSizeMultiplier={1}>{initials}</Text>
      {person.image && <Image source={{ uri: person.image }} style={StyleSheet.absoluteFill} />}
    </View>
  );
}

export function Tag({ children, tone, icon: Icon }: { children: string; tone: ToneName; icon?: LucideIcon }) {
  const { background, text } = useColors()[tone];
  return (
    <View style={[styles.tag, { backgroundColor: background, borderRadius: isIos ? 12 : 8 }]}>
      {Icon && <Icon size={14} color={text} strokeWidth={2.2} />}
      <Text size={13} weight="semibold" color={text} style={styles.shrink}>{children}</Text>
    </View>
  );
}

export function Card({ children, soft, style }: { children: ReactNode; soft?: boolean; style?: ViewStyle }) {
  const colors = useColors();
  return <View style={[{ backgroundColor: soft ? colors.soft.background : colors.card, borderRadius: shape.radius, padding: 16, gap: 12 }, style]}>{children}</View>;
}

/** Title of the group below. With an icon, it is a moment of the day. */
export function Label({ children, icon: Icon, color }: { children: string; icon?: LucideIcon; color?: string }) {
  const colors = useColors();
  return (
    <View style={[styles.label, { paddingLeft: Icon ? 8 : isIos ? 16 : 4 }]}>
      {Icon && <Icon size={18} color={color} strokeWidth={2.2} />}
      <Text accessibilityRole="header" size={Icon && isIos ? 15 : isIos ? 13 : 14} weight={Icon ? "semibold" : isIos ? "medium" : "semibold"} color={Icon ? (isIos ? colors.text : colors.muted) : isIos ? colors.muted : colors.primary}>{children}</Text>
    </View>
  );
}

export function Note({ children, color }: { children: string; color?: string }) {
  return <Text accessibilityRole={color ? "alert" : undefined} size={13} muted color={color} style={{ marginTop: -6, marginHorizontal: isIos ? 16 : 4 }}>{children}</Text>;
}

export function Banner({ icon: Icon, children, onPress }: { icon: LucideIcon; children: string; onPress: () => void }) {
  const { background, text } = useColors().warning;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.banner, { backgroundColor: background, borderRadius: shape.radius - 4 }, pressed && { opacity: 0.7 }]}>
      <Icon size={18} color={text} strokeWidth={2.2} />
      <Text size={15} weight="semibold" color={text} style={styles.fill}>{children}</Text>
      <ChevronRight size={16} color={text} strokeWidth={2.5} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 8 },
  texts: { flex: 1, minWidth: 0 },
  value: { flexDirection: "row", alignItems: "center", gap: 4, maxWidth: "60%" },
  shrink: { flexShrink: 1 },
  fill: { flex: 1 },
  tag: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: 6, paddingHorizontal: 10, paddingVertical: 5 },
  label: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: -8 },
  banner: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 48, paddingHorizontal: 14, paddingVertical: 8 },
});
