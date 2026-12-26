import { doseIn, draftOf, formIn, forms, type IntakeLine, leafletUrl, maxSchedules, type Medicine, type MedicineDraft, newDraft, readDraft, typed, withForm } from "@meditime/client";
import { usePreventRemove } from "@react-navigation/native";
import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import * as Linking from "expo-linking";
import { ChevronRight, FileText, Plus, ScanLine, Trash2 } from "lucide-react-native";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, View } from "react-native";
import { mutations, queries, useAction } from "../client";
import { useFormat } from "../i18n";
import { useColors } from "../theme";
import { Button } from "../ui/Button";
import { Choice } from "../ui/Choice";
import { confirm } from "../ui/confirm";
import { Toggle } from "../ui/controls";
import { Field, Fields } from "../ui/Field";
import { NameSuggestions } from "./NameSuggestions";
import { Card, Group, Label, Note, Row } from "../ui/Group";
import { Screen } from "../ui/Screen";
import { Failure, Loading } from "../ui/states";
import { Text } from "../ui/Text";
import { toast } from "../ui/Toasts";
import { AddIntake } from "./AddIntake";
import { BoxScanner } from "./BoxScanner";
import { IntakeEditor, linesOf } from "./IntakeEditor";
import { IntakeSummary } from "./IntakeSummary";
import { MedicineSearch } from "./MedicineSearch";

/** Adds a medicine (found by name, by its box, or by hand), or changes one. */
export default function MedicineEditor() {
  const { calendarId, medicineId, scan } = useLocalSearchParams<{ calendarId: string; medicineId?: string; scan?: string }>();
  const calendar = useQuery(queries.calendar(calendarId));
  const medicines = useQuery({ ...queries.medicines(calendarId), enabled: !!medicineId });
  const failed = [calendar, medicines].find((query) => query.isError && !query.data);
  if (failed) return <Screen center leave="close"><Failure error={failed.error} onRetry={() => { void calendar.refetch(); void medicines.refetch(); }} /></Screen>;
  if (!calendar.data || (medicineId && !medicines.data)) return <Screen leave="close"><Loading cards={2} /></Screen>;
  return <Steps calendar={calendar.data} found={medicines.data?.find(({ id }) => id === medicineId) ?? null} scan={!!scan} />;
}

type Step = "search" | "scan" | "form" | "intakes" | "add";

function Steps({ calendar, found, scan }: { calendar: { id: string; name: string }; found: Medicine | null; scan: boolean }) {
  const { t, i18n } = useTranslation();
  const format = useFormat();
  const router = useRouter();
  const navigation = useNavigation();
  // As it was when opened: what others change meanwhile must not move what is being typed.
  const [medicine] = useState(found);
  const [draft, setDraft] = useState(medicine && draftOf(medicine, i18n.language));
  const [step, setStep] = useState<Step>(medicine ? "form" : scan ? "scan" : "search");
  const [lines, setLines] = useState<IntakeLine[]>([]);
  const [done, setDone] = useState(false);

  const back: Step | null = step === "add" ? (lines.length > 0 ? "intakes" : "form") : step === "intakes" ? "form" : step === "scan" && (draft || !scan) ? (draft ? "form" : "search") : null;
  const changed = !!draft && (!medicine || JSON.stringify(draft) !== JSON.stringify(draftOf(medicine, i18n.language)));
  // Whatever leaves the page (button, gesture, back key of Android) goes through here.
  usePreventRemove(!done && (back !== null || changed), ({ data }) => {
    if (back) return setStep(back);
    confirm({
      title: t("prescription.leave_title"), text: t("medicine_form.leave_text", { name: draft?.name || t("medicine_form.new") }),
      yes: t("prescription.leave"), no: t("prescription.stay"),
      onYes: () => navigation.dispatch(data.action),
    });
  });
  const leave = () => (router.canGoBack() ? router.back() : router.replace(`/calendar/${calendar.id}/boxes`));
  useEffect(() => { if (done) leave(); }, [done]); // eslint-disable-line react-hooks/exhaustive-deps -- once, when done

  const pick = (picked: Parameters<typeof newDraft>[0]) => { setDraft(newDraft(picked)); setStep("form"); };
  const over = draft ? [draft.name, draft.dose && `${draft.dose} mg`].filter(Boolean).join(" ") || calendar.name : calendar.name;
  if (step === "scan") {
    return (
      <BoxScanner
        onLeave={leave}
        onSearch={draft ? undefined : () => setStep("search")}
        onFound={({ name, dose, pharmaceuticalForm, fmdCode }) => {
          if (!draft) return pick({ name: name ?? "", dose: doseIn(dose), fmdCode, form: formIn(pharmaceuticalForm) });
          // The box only fills in what is still empty: the name, like the form, may have been chosen on purpose.
          setDraft({ ...draft, name: draft.name || name || "", dose: draft.dose || doseIn(dose), fmdCode });
          setStep("form");
        }}
        onByHand={(fmdCode) => { if (draft) { setDraft({ ...draft, fmdCode }); setStep("form"); } else pick({ name: "", dose: "", fmdCode }); }}
      />
    );
  }
  if (!draft) return <MedicineSearch over={calendar.name} onPick={pick} onScan={() => setStep("scan")} />;
  if (step === "add") return <AddIntake over={over} form={draft.form} room={maxSchedules - lines.length} onLeave={leave} onAdd={(added) => { setLines([...lines, ...linesOf(added, format.tablets)]); setStep("intakes"); }} />;
  if (step === "intakes") return <IntakeEditor over={over} form={draft.form} lines={lines} onChange={setLines} onAdd={() => setStep("add")} onLeave={leave} onDone={(schedules) => { setDraft({ ...draft, schedules }); setStep("form"); }} />;
  return (
    <Form
      calendar={calendar}
      medicine={medicine}
      draft={draft}
      onChange={(change) => setDraft({ ...draft, ...change })}
      onScan={() => setStep("scan")}
      onIntakes={() => { setLines(linesOf(draft.schedules, format.tablets)); setStep(draft.schedules.length > 0 ? "intakes" : "add"); }}
      onLeave={leave}
      onDone={() => setDone(true)}
    />
  );
}

function Form({ calendar, medicine, draft, onChange, onScan, onIntakes, onLeave, onDone }: {
  calendar: { id: string; name: string }; medicine: Medicine | null; draft: MedicineDraft; onChange: (change: Partial<MedicineDraft>) => void;
  onScan: () => void; onIntakes: () => void; onLeave: () => void; onDone: () => void;
}) {
  const { t, i18n } = useTranslation();
  const format = useFormat();
  const colors = useColors();
  const create = useAction(mutations.createMedicine(calendar.id));
  const update = useAction(mutations.updateMedicine(calendar.id));
  const changeStock = useAction(mutations.changeStock(calendar.id));
  const remove = useAction(mutations.deleteMedicine(calendar.id));
  const restore = useAction(mutations.restoreMedicine(calendar.id));
  const catalog = useQuery({ ...queries.catalog(draft.fmdCode ?? ""), enabled: !!draft.fmdCode });
  const leaflet = leafletUrl(catalog.data, draft.fmdCode, i18n.language);

  const { dose, box, threshold, stock, stockDelta, values } = readDraft(draft, medicine, i18n.language);
  const saving = create.isPending || update.isPending || changeStock.isPending;
  const save = async () => {
    if (!values || saving) return;
    try {
      if (!medicine) await create.mutateAsync({ ...values, stock: stock || undefined });
      else {
        await update.mutateAsync({ medicineId: medicine.id, ...values });
        if (stockDelta) await changeStock.mutateAsync({ medicineId: medicine.id, reason: "correction", delta: stockDelta });
      }
      onDone();
    } catch { /* Already told by useAction; the page stays open to try again. */ }
  };
  const discard = ({ id, name }: Medicine) => void remove.mutateAsync(id).then(() => {
    toast(t("medicine_form.deleted", { name }), { label: t("cancel"), onPress: () => restore.mutate(id) });
    onDone();
  }, () => undefined);
  // After a number, the unit is a common noun; German writes those with a capital.
  const unit = i18n.language.startsWith("de") ? format.unit(draft.form) : format.unit(draft.form).toLocaleLowerCase(i18n.language);
  const number = (label: string, key: "box" | "stock" | "threshold", decimal = false) =>
    <Field label={label} suffix={unit} keyboardType={decimal ? "decimal-pad" : "number-pad"} maxLength={8} value={draft[key]} onChangeText={(text) => onChange({ [key]: text })} />;

  return (
    <Screen
      title={medicine?.name ?? t("medicine_list.add")}
      over={calendar.name}
      leave="close"
      onLeave={onLeave}
      action={medicine ? { icon: Trash2, label: `${t("calendar_week.delete")} : ${medicine.name}`, onPress: () => { if (!remove.isPending) discard(medicine); } } : undefined}
      footer={<Button busy={saving} disabled={!values || remove.isPending} onPress={() => void save()}>{medicine ? t("calendar_week.save") : t("medicine_form.add")}</Button>}
    >
      <Fields>
        <Field label={t("medicine_form.name")} maxLength={200} value={draft.name} onChangeText={(name) => onChange({ name })} />
        <Field label={t("medicine_form.dose")} suffix="mg" keyboardType="decimal-pad" maxLength={10} value={draft.dose} onChangeText={(text) => onChange({ dose: text })} />
      </Fields>
      <NameSuggestions name={draft.name} onPick={(known) => onChange({ ...(known.form ? withForm(draft, known.form) : {}), name: known.name, fmdCode: known.fmdCode, ...(known.dose && { dose: known.dose }) })} />
      <View style={styles.pair}>
        <Button kind="glass" small icon={ScanLine} style={styles.half} onPress={onScan}>{t("scan.this")}</Button>
        {leaflet && <Button kind="glass" small icon={FileText} style={styles.half} onPress={() => void Linking.openURL(leaflet).catch(() => undefined)}>{t("medicine_form.leaflet")}</Button>}
      </View>
      <Group>
        <Choice label={t("medicine_form.form")} value={draft.form} onChange={(form) => onChange(withForm(draft, form))} options={forms.map((id) => ({ id, label: t(`forms.${id}`) }))} />
        <Row title={t("medicine_form.in_pillbox")} right={<Toggle label={t("medicine_form.in_pillbox")} on={draft.inPillbox} onChange={(inPillbox) => onChange({ inPillbox })} />} />
      </Group>
      <Note>{t("medicine_form.in_pillbox_hint")}</Note>
      <Label>{t("medicine_form.when")}</Label>
      <Pressable accessibilityRole="button" accessibilityHint={t("medicine_form.when")} onPress={onIntakes} style={({ pressed }) => pressed && { opacity: 0.6 }}>
        <Card style={styles.intakes}>
          <View style={styles.fill}><IntakeSummary schedules={draft.schedules} form={draft.form} icons /></View>
          <ChevronRight size={18} color={colors.muted} strokeWidth={2.2} />
        </Card>
      </Pressable>
      <Label>{t("medicine_list.stock")}</Label>
      <Fields>
        {number(t("medicine_form.box"), "box")}
        {number(t("medicine_form.left"), "stock", true)}
        {number(t("medicine_form.warn_at"), "threshold")}
      </Fields>
      {box === 0 && <Note>{t("medicine_form.untracked_hint")}</Note>}
      {[dose, box, stock, threshold].includes(undefined) && <Text accessibilityRole="alert" size={15} color={colors.danger.text}>{t("medicine_form.invalid_number")}</Text>}
      {medicine && !!box && stock !== undefined && <Button kind="soft" icon={Plus} onPress={() => onChange({ stock: typed(Math.round((stock + box) * 100) / 100, i18n.language) })}>{t("medicine_list.refill")}</Button>}
    </Screen>
  );
}

const styles = StyleSheet.create({
  pair: { flexDirection: "row", gap: 10 },
  half: { flex: 1, alignSelf: "auto" },
  intakes: { flexDirection: "row", alignItems: "center" },
  fill: { flex: 1 },
});
