import { type Form, type IntakeSchedule, intakesByMoment } from "@meditime/client";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import { useFormat } from "../i18n";
import { useColors } from "../theme";
import { moments } from "../ui/moments";
import { Text } from "../ui/Text";

/** `Matin : 1`, `Soir : 1 puis ½, en alternance`: one line for each moment, or for those taken alike. */
export function IntakeSummary({ schedules, form = "tablet", icons, color, struck }: { schedules: IntakeSchedule[]; /** Gives the unit of what is taken. */ form?: Form; icons?: boolean; color?: string; struck?: boolean }) {
  const { t } = useTranslation();
  const format = useFormat();
  const colors = useColors();
  const lines = intakesByMoment(schedules, format, form);
  if (lines.length === 0) return <Text size={16} muted>{t("intakes.none")}</Text>;
  return (
    <View style={{ gap: icons ? 8 : 4 }}>
      {lines.map(({ text, times }) => (
        <View key={text} style={styles.line}>
          {icons && moments.filter(({ id }) => times.includes(id)).map(({ id, icon: Icon }) => <View key={id} style={styles.icon}><Icon size={18} color={colors[id]} strokeWidth={2.2} /></View>)}
          <Text size={16} color={color} style={[styles.text, struck && styles.struck]}><Text size={16} weight="strong" color={color}>{format.moments(times)}</Text>{t("intake_editor.colon")}{text}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({ line: { flexDirection: "row", gap: 8 }, icon: { height: 22, justifyContent: "center" }, text: { flex: 1 }, struck: { textDecorationLine: "line-through" } });
