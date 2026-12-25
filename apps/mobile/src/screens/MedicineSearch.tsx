import { doseIn, type Form, formIn } from "@meditime/client";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { Plus, ScanLine, Search } from "lucide-react-native";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, TextInput, View } from "react-native";
import { queries, useErrorText } from "../client";
import { useFormat } from "../i18n";
import { useColors } from "../theme";
import { Button } from "../ui/Button";
import { Group, Label, Row, Value } from "../ui/Group";
import { Screen } from "../ui/Screen";
import { Loading } from "../ui/states";
import { Text } from "../ui/Text";

export function MedicineSearch({ over, onPick, onScan }: { over: string; onPick: (found: { name: string; dose: string; fmdCode: string | null; form?: Form }) => void; onScan: () => void }) {
  const { t } = useTranslation();
  const format = useFormat();
  const colors = useColors();
  const router = useRouter();
  const errorText = useErrorText();
  const [text, setText] = useState("");
  const [asked, setAsked] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setAsked(text), 250);
    return () => clearTimeout(timer);
  }, [text]);
  const catalog = useQuery(queries.catalog(asked));
  const name = text.trim();
  const settled = name.length >= 2 && asked === text;
  const byHand = () => { if (name) onPick({ name, dose: "", fmdCode: null }); };
  return (
    <Screen title={t("medicine_list.add")} over={over} leave="close" onLeave={() => router.back()}>
      <View style={[styles.search, { backgroundColor: colors.card }]}>
        <Search size={20} color={colors.muted} strokeWidth={2.2} />
        <TextInput accessibilityLabel={t("medicine_form.search")} placeholder={t("medicine_form.search")} placeholderTextColor={colors.outline} selectionColor={colors.primary} autoFocus autoCorrect={false} maxLength={100} value={text} onChangeText={setText} returnKeyType="done" onSubmitEditing={byHand} style={[styles.input, { color: colors.text }]} />
      </View>
      <Button kind="soft" icon={ScanLine} onPress={onScan}>{t("scan.this")}</Button>
      {settled && catalog.error && <Text accessibilityRole="alert" size={15} color={colors.danger.text}>{errorText(catalog.error)}</Text>}
      {/* While the list is asked for: the page would otherwise look as if nothing was found. */}
      {name.length >= 2 && !catalog.data?.length && !catalog.error && (!settled || catalog.isPending) && <Loading cards={1} />}
      {name.length >= 2 && !!catalog.data?.length && (
        <>
          <Label>{t("medicine_form.catalog")}</Label>
          <Group>
            {catalog.data.map((item) => {
              const dose = doseIn(item.dose);
              return <Row key={item.id} title={item.name ?? name} text={[dose ? format.dose(Number(dose)) : item.dose, item.packaging].filter(Boolean).join(" · ")} right={<Value />} onPress={() => onPick({ name: item.name ?? name, dose, fmdCode: item.fmdCode, form: formIn(item.pharmaceuticalForm) })} />;
            })}
          </Group>
        </>
      )}
      {!!name && (
        <>
          <Label>{settled && catalog.data?.length === 0 ? t("medicine_form.not_found") : t("medicine_form.not_listed")}</Label>
          <Group><Row title={t("medicine_form.add_by_hand", { name })} color={colors.primary} left={<Plus size={20} color={colors.primary} strokeWidth={2.4} />} onPress={byHand} /></Group>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  search: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 52, borderRadius: 26, paddingHorizontal: 16 },
  input: { flex: 1, fontSize: 17, paddingVertical: 12 },
});
