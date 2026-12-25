import { type LegalBlock, type LegalName, legalTexts } from "@meditime/client";
import { ChevronDown, ChevronRight } from "lucide-react-native";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import { contactAddress, writeToUs } from "../contact";
import { useColors } from "../theme";
import { Group, Note, Row } from "../ui/Group";
import { Screen } from "../ui/Screen";
import { Text } from "../ui/Text";

export const Privacy = () => <Legal name="privacy" />;
export const Terms = () => <Legal name="terms" />;

/** Titles first: the answer opens under the one touched. */
function Legal({ name }: { name: LegalName }) {
  const { t } = useTranslation();
  const colors = useColors();
  const [open, setOpen] = useState<number | null>(null);
  const show = (block: LegalBlock, at: string) => {
    if (block === "contact") return <Text accessibilityRole="link" size={16} weight="semibold" color={colors.primary} onPress={writeToUs}>{contactAddress}</Text>;
    if ("title" in block) return <Text size={16} weight="semibold">{t(`${at}.${block.title}`)}</Text>;
    if ("text" in block) return <Text size={16} muted>{t(`${at}.${block.text}`)}</Text>;
    return <View style={styles.list}>{block.list.map((item) => <View key={item} style={styles.item}><Text size={16} muted>•</Text><Text size={16} muted style={styles.fill}>{t(`${at}.${item}`)}</Text></View>)}</View>;
  };
  return (
    <Screen title={t(`${name}.label`)} over={t("preferences.help")} leave="back" tabs>
      <Group>
        {legalTexts[name].map((blocks, index) => {
          const at = `${name}.section${index + 1}`, on = open === index, Arrow = on ? ChevronDown : ChevronRight;
          return (
            <View key={index}>
              {/* Titles are numbered in the texts themselves. */}
              <Row title={t(`${at}.title`).replace(/^\d+\.\s*/, "")} left={<Text size={16} weight="semibold" muted style={styles.number}>{index + 1}</Text>} right={<Arrow size={16} color={colors.muted} strokeWidth={2.4} />} height={56} expanded={on} onPress={() => setOpen(on ? null : index)} />
              {on && <View style={styles.answer}>{blocks.map((block, n) => <View key={n}>{show(block, at)}</View>)}</View>}
            </View>
          );
        })}
      </Group>
      <Note>{`${t("preferences.touch_to_read")} ${t(`${name}.last_update`)}.`}</Note>
    </Screen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  number: { width: 18 },
  answer: { gap: 12, paddingHorizontal: 16, paddingBottom: 18 },
  list: { gap: 8 },
  item: { flexDirection: "row", gap: 8 },
});
