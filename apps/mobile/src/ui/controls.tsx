import { Check, type LucideIcon, Minus, Plus } from "lucide-react-native";
import { stepFrom } from "@meditime/client";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Platform, Pressable, StyleSheet, Switch, TextInput, View } from "react-native";
import { isIos, shape, useColors } from "../theme";
import { Text } from "./Text";

type Option<T extends string> = { id: T; label: string; icon?: LucideIcon; color?: string };
type ChoiceProps<T extends string> = { label: string; options: Option<T>[]; value: T; onChange: (id: T) => void };

/** One choice among two or three, side by side. */
export function Segments<T extends string>({ label, options, value, onChange }: ChoiceProps<T>) {
  const colors = useColors();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={[isIos ? styles.segmentsIos : styles.segments, { backgroundColor: colors.segment, borderColor: colors.outline }]}>
      {options.map((option, index) => {
        const on = option.id === value;
        return (
          <Pressable
            key={option.id}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            onPress={() => onChange(option.id)}
            style={[styles.segment, isIos
              ? [styles.pill, on && { backgroundColor: colors.segmentOn, boxShadow: "0 1px 4px rgba(0,0,0,0.12)" }]
              : [index > 0 && { borderLeftWidth: 1, borderLeftColor: colors.outline }, on && { backgroundColor: colors.soft.background }]]}
          >
            {on && !isIos && <Check size={16} color={colors.soft.text} strokeWidth={2.4} />}
            <Text size={14} weight="semibold" color={on && !isIos ? colors.soft.text : undefined} center style={styles.shrink}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** One choice among a few, as separate buttons. A last line that is not full keeps the width of the others. */
export function Chips<T extends string>({ label, options, value, onChange, columns }: ChoiceProps<T> & { columns: 2 | 3 }) {
  const colors = useColors();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.chips}>
      {options.map(({ id, label: text, icon: Icon, color }) => {
        const on = id === value;
        return (
          <Pressable key={id} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => onChange(id)} style={[styles.chip, { flexBasis: columns === 2 ? "46%" : "30%", backgroundColor: on ? colors.primary : colors.card }]}>
            {Icon && <Icon size={18} color={on ? colors.onPrimary : color} strokeWidth={2.2} />}
            <Text size={15} weight="semibold" color={on ? colors.onPrimary : undefined} center style={styles.shrink}>{text}</Text>
          </Pressable>
        );
      })}
      {Array.from({ length: (columns - (options.length % columns)) % columns }, (_, i) => <View key={i} style={[styles.filler, { flexBasis: columns === 2 ? "46%" : "30%" }]} />)}
    </View>
  );
}

/** A number changed without a keyboard; keeping a finger on a sign goes on. */
export function Stepper({ label, value, text, step = 1, min, max, parse, onChange }: {
  label: string; value: number; text: string; step?: number; min: number; max: number; parse?: (text: string) => number | null; onChange: (value: number) => void;
}) {
  const { t } = useTranslation();
  const colors = useColors();
  // Null while the number is only shown; what is typed is read when the field is left.
  const [typing, setTyping] = useState<string | null>(null);
  const commit = () => {
    const read = typing ? parse!(typing) : null;
    if (read !== null && read <= max) onChange(read);
    setTyping(null);
  };
  const latest = useRef({ value, onChange });
  useEffect(() => { latest.current = { value, onChange }; });
  const timer = useRef<ReturnType<typeof setInterval>>(undefined);
  const stop = () => clearInterval(timer.current);
  useEffect(() => stop, []);
  const move = (by: number) => {
    const next = stepFrom(latest.current.value, step, by > 0, min, max);
    if (next === latest.current.value) stop();
    else latest.current.onChange(next);
  };
  const sign = (Icon: LucideIcon, name: string, by: number, off: boolean) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${name} : ${label}`}
      accessibilityState={{ disabled: off }}
      disabled={off}
      onPress={() => move(by)}
      onLongPress={() => { stop(); timer.current = setInterval(() => move(by), 90); }}
      onPressOut={stop}
      style={({ pressed }) => [styles.sign, { opacity: off ? 0.35 : pressed ? 0.5 : 1 }]}
    >
      <Icon size={18} color={colors.primary} strokeWidth={2.4} />
    </Pressable>
  );
  return (
    <View style={[styles.stepper, { backgroundColor: isIos ? colors.neutral.background : colors.field }]}>
      {sign(Minus, t("intake_add.less"), -step, value <= min)}
      {parse
        ? <TextInput
            accessibilityLabel={label} value={typing ?? ""} placeholder={text} placeholderTextColor={typing === null ? colors.text : colors.muted}
            onFocus={() => setTyping("")} onChangeText={setTyping} onBlur={commit} returnKeyType="done" selectTextOnFocus autoCorrect={false}
            style={[styles.typed, { color: colors.text }]}
          />
        : <Text accessibilityLiveRegion="polite" size={17} weight="strong" center style={styles.number}>{text}</Text>}
      {sign(Plus, t("intake_add.more"), step, value >= max)}
    </View>
  );
}

/** On or off, with the system's own switch. */
export function Toggle({ label, on, disabled, onChange }: { label: string; on: boolean; disabled?: boolean; onChange: (on: boolean) => void }) {
  const colors = useColors();
  const track = isIos ? colors.noon : colors.primary;
  return (
    <Switch
      accessibilityLabel={label} value={on} disabled={disabled} onValueChange={onChange}
      trackColor={{ true: track, false: colors.switchOff }} ios_backgroundColor={colors.switchOff}
      // The iPhone draws its own white button.
      thumbColor={isIos ? (Platform.OS === "web" ? "#FFFFFF" : undefined) : on ? colors.onPrimary : colors.outline}
      {...(Platform.OS === "web" && { activeThumbColor: isIos ? "#FFFFFF" : colors.onPrimary })}
    />
  );
}

/** The box of a line that can be ticked. */
export function Tick({ on }: { on: boolean }) {
  const colors = useColors();
  return <View style={[styles.tick, { borderRadius: isIos ? 8 : 4, borderColor: on ? colors.primary : colors.outline, backgroundColor: on ? colors.primary : "transparent" }]}>{on && <Check size={17} color={colors.onPrimary} strokeWidth={3} />}</View>;
}

/** The mark of the chosen line in a list of choices. */
export function Mark({ on }: { on: boolean }) {
  const colors = useColors();
  if (isIos) return <View style={styles.mark}>{on && <Check size={22} color={colors.primary} strokeWidth={2.6} />}</View>;
  return <View style={[styles.radio, { borderColor: on ? colors.primary : colors.muted }]}>{on && <View style={[styles.dot, { backgroundColor: colors.primary }]} />}</View>;
}

export function StockBar({ share, low }: { share: number; low: boolean }) {
  const colors = useColors();
  return (
    <View style={[styles.bar, { backgroundColor: colors.track }]}>
      <View style={{ width: `${Math.min(100, Math.max(0, share * 100))}%`, height: "100%", backgroundColor: low ? colors.low : colors.noon }} />
    </View>
  );
}

const styles = StyleSheet.create({
  segmentsIos: { flexDirection: "row", minHeight: 40, borderRadius: 20, padding: 3 },
  segments: { flexDirection: "row", minHeight: 44, borderRadius: 22, borderWidth: 1, overflow: "hidden" },
  segment: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingHorizontal: 6, paddingVertical: 6 },
  pill: { borderRadius: 17 },
  shrink: { flexShrink: 1 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  chip: { flexGrow: 1, minHeight: 48, borderRadius: shape.radius - 8, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 8, paddingVertical: 6 },
  filler: { flexGrow: 1, paddingHorizontal: 8 },
  stepper: { flexDirection: "row", alignItems: "center", borderRadius: 22 },
  sign: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  number: { minWidth: 26 },
  typed: { width: 56, flexGrow: 0, flexShrink: 0, height: 44, paddingHorizontal: 4, paddingVertical: 0, fontSize: 17, fontWeight: "700", textAlign: "center" },
  mark: { width: 26 },
  tick: { width: 26, height: 26, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  dot: { width: 10, height: 10, borderRadius: 5 },
  bar: { height: isIos ? 8 : 4, borderRadius: 4, overflow: "hidden" },
});
