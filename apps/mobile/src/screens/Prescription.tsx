import {
  changesToSave, comparePrescription, type Form, type IntakeLine, type IntakeSchedule, isUnread, type LineChanges, maxSchedules, type Medicine, momentChanges, type PrescriptionLine,
  readDose, reviewLines, today, typed, unchangedLine,
} from "@meditime/client";
import { usePreventRemove } from "@react-navigation/native";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import * as Linking from "expo-linking";
import { useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import { Camera, ChevronRight, FileText, FileUp, Images, Minus, Pencil, Plus } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, View } from "react-native";
import { mutations, queries, useAction, useErrorText } from "../client";
import { type Document, DocumentError, forget, openPdf, pickDocument } from "../document";
import { useFormat } from "../i18n";
import { shape, useColors } from "../theme";
import { Button, IconButton } from "../ui/Button";
import { confirm } from "../ui/confirm";
import { Segments } from "../ui/controls";
import { Field, Fields } from "../ui/Field";
import { NameSuggestions } from "./NameSuggestions";
import { Card, Group, Label } from "../ui/Group";
import { ImageViewer } from "../ui/ImageViewer";
import { Screen } from "../ui/Screen";
import { Failure, Loading, Message, NotFound } from "../ui/states";
import { Text } from "../ui/Text";
import { toast } from "../ui/Toasts";
import { AddIntake } from "./AddIntake";
import { IntakeEditor, linesOf } from "./IntakeEditor";
import { IntakeSummary } from "./IntakeSummary";

type Review = { lines: PrescriptionLine[]; absent: Medicine[] };
/** A line being corrected, or completed with what could not be read. */
type Draft = { line: PrescriptionLine; name: string; dose: string; schedules: IntakeSchedule[] };

/** Reads a prescription, shows what it changes, and saves only what the person agrees to. */
export default function Prescription() {
  const { calendarId } = useLocalSearchParams<{ calendarId: string }>();
  const { t, i18n } = useTranslation();
  const format = useFormat();
  const errorText = useErrorText();
  const router = useRouter();
  const navigation = useNavigation();
  const calendar = useQuery(queries.calendar(calendarId));
  const medicines = useQuery(queries.medicines(calendarId));
  const analysis = useMutation(mutations.analyzePrescription());
  const [shown, setShown] = useState<Document | null>(null);
  const [review, setReview] = useState<Review | null>(null);
  const [removed, setRemoved] = useState<string[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [step, setStep] = useState<"line" | "intakes" | "add">("line");
  const [intakes, setIntakes] = useState<IntakeLine[]>([]);
  const [done, setDone] = useState(false);
  // One picker at a time: a second one would fail.
  const picking = useRef(false);

  useEffect(() => () => { if (shown) forget(shown.uri); }, [shown]);

  const up = !draft ? null : step === "add" && intakes.length > 0 ? () => setStep("intakes") : step !== "line" ? () => setStep("line") : isUnread(draft.line) ? null : () => setDraft(null);
  const started = analysis.isPending || !!review?.lines.length;
  // Whatever leaves the page (button, gesture, back key of Android) goes through here.
  usePreventRemove(!done && started, ({ data }) => {
    if (up) return up();
    confirm({
      title: t("prescription.leave_title"), text: t("prescription.leave_text"), yes: t("prescription.leave"), no: t("prescription.stay"),
      onYes: () => navigation.dispatch(data.action),
    });
  });
  const leave = () => (router.canGoBack() ? router.back() : router.replace(`/calendar/${calendarId}/boxes`));
  useEffect(() => { if (done) leave(); }, [done]); // eslint-disable-line react-hooks/exhaustive-deps -- once, when done

  const failed = [calendar, medicines].find((query) => query.isError && !query.data);
  if (failed) return <Screen center leave="close" onLeave={leave}><Failure error={failed.error} onRetry={() => { void calendar.refetch(); void medicines.refetch(); }} /></Screen>;
  if (!calendar.data || !medicines.data) return <Screen leave="close" onLeave={leave}><Loading cards={2} /></Screen>;
  if (calendar.data.role === "viewer") return <Screen center leave="close" onLeave={leave}><NotFound /></Screen>;

  const edit = (line: PrescriptionLine) => { setDraft({ line, name: line.name, dose: line.doseMg === null ? "" : typed(line.doseMg, i18n.language), schedules: line.schedules }); setStep("line"); };
  /** What could not be read is asked first, one medicine at a time. */
  const show = (next: Review) => {
    setReview(next);
    const unread = next.lines.find(isUnread);
    if (unread) edit(unread); else setDraft(null);
  };
  const replace = (key: number, next: PrescriptionLine | null) => review && show({ ...review, lines: review.lines.flatMap((line) => (line.key !== key ? [line] : next ? [next] : [])) });

  const read = async (from: Parameters<typeof pickDocument>[0]) => {
    if (picking.current) return;
    picking.current = true;
    try {
      const document = await pickDocument(from);
      if (!document) return;
      setReview(null); setRemoved([]); setDraft(null);
      setShown(document);
      const result = await analysis.mutateAsync(document.sent).catch(() => null); // The page tells the failure.
      if (!result) return;
      // Compared with what the calendar holds now, not when the page was opened.
      const known = (await medicines.refetch()).data ?? medicines.data;
      const { lines, absent } = comparePrescription(result.medicines, known, today());
      show({ lines: lines.map((line, key) => ({ ...line, key })), absent });
    } catch (error) {
      if (!(error instanceof DocumentError)) toast(t("errors.internal_error"));
      else if (error.reason === "no_camera") confirm({ title: t("prescription.take_photo"), text: t("prescription.need_camera"), yes: t("scan.open_settings"), no: t("cancel"), danger: false, onYes: () => void Linking.openSettings() });
      else toast(t(`prescription.${error.reason}`));
    } finally { picking.current = false; }
  };

  const over = t("prescription.title", { name: calendar.data.name });
  if (draft) {
    const form = draft.line.form ?? "tablet";
    const editing = [draft.name, draft.dose && `${draft.dose} mg`].filter(Boolean).join(" ") || over;
    if (step === "add") return <AddIntake over={editing} form={form} room={maxSchedules - intakes.length} onLeave={leave} onAdd={(added) => { setIntakes([...intakes, ...linesOf(added, format.tablets)]); setStep("intakes"); }} />;
    if (step === "intakes") return <IntakeEditor over={editing} form={form} lines={intakes} onChange={setIntakes} onAdd={() => setStep("add")} onLeave={leave} onDone={(schedules) => { setDraft({ ...draft, schedules }); setStep("line"); }} />;
    return (
      <LineForm
        over={over} draft={draft} shown={shown} onChange={(change) => setDraft({ ...draft, ...change })} onLeave={leave}
        onIntakes={() => { setIntakes(linesOf(draft.schedules, format.tablets)); setStep(draft.schedules.length > 0 ? "intakes" : "add"); }}
        onDone={(next) => replace(draft.line.key, next)}
      />
    );
  }
  if (review?.lines.length) return <Changes calendarId={calendarId} over={over} review={review} shown={shown} removed={removed} onRemoved={setRemoved} onEdit={edit} onLeave={leave} onSaved={() => setDone(true)} />;

  if (analysis.isPending || (analysis.isSuccess && !review)) {
    return (
      <Screen title={t("prescription.start_title")} over={calendar.data.name} leave="close" onLeave={leave}>
        {shown && <DocumentView shown={shown} />}
        <Text accessibilityLiveRegion="polite" weight="semibold" center>{t("prescription.reading")}</Text>
        <Loading cards={2} />
      </Screen>
    );
  }
  const tried = analysis.isError || !!review;
  return (
    <Screen center leave="close" onLeave={leave}>
      <Message
        icon={tried ? Camera : FileText}
        tone={analysis.isError ? "warning" : undefined}
        title={t(analysis.isError ? "prescription.failed" : review ? "prescription.nothing_title" : "prescription.start_title")}
        actions={<>
          <Button icon={Camera} onPress={() => void read("camera")}>{t("prescription.take_photo")}</Button>
          <Button kind="soft" icon={Images} onPress={() => void read("library")}>{t("prescription.from_photos")}</Button>
          <Button kind="soft" icon={FileUp} onPress={() => void read("file")}>{t("prescription.from_files")}</Button>
          {tried && <Button kind="text" onPress={() => router.replace({ pathname: "/medicine", params: { calendarId } })}>{t("prescription.by_hand")}</Button>}
        </>}
      >
        {analysis.isError ? errorText(analysis.error) : t(review ? "prescription.nothing_text" : "prescription.start_text")}
      </Message>
      {!tried && <Text size={14} muted center>{t("prescription.privacy")}</Text>}
    </Screen>
  );
}

function DocumentView({ shown, tall }: { shown: Document; tall?: boolean }) {
  const { t } = useTranslation();
  const colors = useColors();
  const [open, setOpen] = useState(false);
  const pdf = shown.sent.mediaType === "application/pdf";
  return (
    <View style={styles.document}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("prescription.enlarge")}
        onPress={() => { if (pdf) void openPdf(shown.uri).catch(() => toast(t("errors.internal_error"))); else setOpen(true); }}
        style={({ pressed }) => [{ borderRadius: shape.radius, overflow: "hidden", backgroundColor: colors.card }, pressed && { opacity: 0.7 }]}
      >
        {pdf
          ? <View style={styles.file}><FileText size={24} color={colors.primary} strokeWidth={2} /><Text weight="semibold" numberOfLines={1} style={styles.fill}>{shown.name}</Text></View>
          : <Image source={shown.uri} cachePolicy="none" contentFit="cover" contentPosition="top" style={{ height: tall ? 190 : 116 }} />}
      </Pressable>
      <Text size={13} muted style={styles.hint}>{t("prescription.enlarge")}</Text>
      {open && <ImageViewer uri={shown.uri} onClose={() => setOpen(false)} />}
    </View>
  );
}

function Changes({ calendarId, over, review, shown, removed, onRemoved, onEdit, onLeave, onSaved }: {
  calendarId: string; over: string; review: Review; shown: Document | null; removed: string[]; onRemoved: (ids: string[]) => void;
  onEdit: (line: PrescriptionLine) => void; onLeave: () => void; onSaved: () => void;
}) {
  const { t } = useTranslation();
  const format = useFormat();
  const colors = useColors();
  const save = useAction(mutations.changeMedicines(calendarId));
  const compared = reviewLines(review.lines);
  const { added, changed, same } = compared;
  const counts = [["added", added.length], ["changed", changed.length], ["removed", removed.length]] as const;
  const nothing = counts.every(([, count]) => count === 0);
  const summary = counts.filter(([, count]) => count > 0).map(([key, count]) => t(`prescription.count_${key}`, { count })).join(", ");
  const submit = () => void save.mutateAsync(changesToSave(compared, removed)).then(() => { toast(t("prescription.saved")); onSaved(); }, () => undefined);
  return (
    <Screen title={t("prescription.changes")} over={over} leave="close" onLeave={onLeave} footer={<Button busy={save.isPending} disabled={nothing} onPress={submit}>{t("prescription.save")}</Button>}>
      <Text size={16} muted style={styles.intro}>{nothing ? t("prescription.no_change") : `${summary}. ${t("prescription.not_saved")}`}</Text>
      {shown && <DocumentView shown={shown} />}
      {[{ title: t("prescription.new"), items: added }, { title: t("prescription.changed"), items: changed }].map(({ title, items }) => items.length > 0 && (
        <View key={title} style={styles.section}>
          <Label>{title}</Label>
          {items.map((item) => <Changed key={item.line.key} item={item} onEdit={() => onEdit(item.line)} />)}
        </View>
      ))}
      {same.length > 0 && <>
        <Label>{t("prescription.same")}</Label>
        <Group>{same.map(({ line }) => <View key={line.key} style={styles.row}><Name line={line} /><Edit line={line} onEdit={() => onEdit(line)} /></View>)}</Group>
      </>}
      {review.absent.length > 0 && <>
        <Label>{t("prescription.absent")}</Label>
        <Group>
          {review.absent.map(({ id, name, doseMg }) => {
            const gone = removed.includes(id);
            return (
              <View key={id} style={styles.absent}>
                <View style={styles.choice}>
                  <View style={styles.absentName}><Text weight="strong">{name}</Text>{doseMg !== null && <Text size={14} muted>{format.dose(doseMg)}</Text>}</View>
                  <View style={styles.segments}>
                    <Segments label={name} value={gone ? "remove" : "keep"} onChange={(choice) => onRemoved(choice === "keep" ? removed.filter((other) => other !== id) : [...new Set([...removed, id])])} options={[{ id: "keep", label: t("prescription.keep") }, { id: "remove", label: t("calendar_week.delete") }]} />
                  </View>
                </View>
                {gone && <Text size={14} color={colors.danger.text}>{t("prescription.will_delete")}</Text>}
              </View>
            );
          })}
        </Group>
      </>}
    </Screen>
  );
}

function Name({ line }: { line: PrescriptionLine }) {
  const { t } = useTranslation();
  const format = useFormat();
  const before = line.current && line.current.doseMg !== line.doseMg ? format.dose(line.current.doseMg) || t("prescription.no_dose") : null;
  const dose = format.dose(line.doseMg) || (before ? t("prescription.no_dose") : "");
  return (
    <Text weight="strong" style={styles.fill}>
      {line.name}
      {!!(before || dose) && <Text size={14} muted style={styles.plain}>{before ? `  ${before} → ` : "  "}<Text size={14} style={styles.plain}>{dose}</Text></Text>}
    </Text>
  );
}

function Edit({ line, onEdit }: { line: PrescriptionLine; onEdit: () => void }) {
  const { t } = useTranslation();
  return <IconButton plain icon={Pencil} label={t("medicine_form.edit", { name: line.name })} onPress={onEdit} />;
}

function Changed({ item, onEdit }: { item: LineChanges; onEdit: () => void }) {
  const { t } = useTranslation();
  const { line } = item, { touched, still } = momentChanges(item);
  return (
    <Card style={styles.changed}>
      <View style={styles.head}><Name line={line} /><Edit line={line} onEdit={onEdit} /></View>
      {touched.map(({ moment, before, after }) => (
        <View key={moment} style={styles.moment}>
          {before.length > 0 && <Change gone schedules={before} form={line.form} />}
          {after.length > 0 && <Change schedules={after} form={line.form} />}
        </View>
      ))}
      {!line.schedules.length && !touched.length && <Text size={14} muted>{t("intakes.none")}</Text>}
      {still.length > 0 && <Text size={14} muted>{t("prescription.still", { moments: still.map((moment) => t(moment)).join(", ") })}</Text>}
    </Card>
  );
}

function Change({ gone, schedules, form }: { gone?: boolean; schedules: IntakeSchedule[]; form?: Form }) {
  const { t } = useTranslation();
  const colors = useColors();
  const { background, text } = gone ? colors.danger : colors.good;
  const Icon = gone ? Minus : Plus;
  return (
    <View accessible style={[styles.change, { backgroundColor: background, borderRadius: shape.radius - 8 }]}>
      <Icon size={18} color={text} strokeWidth={2.4} />
      <View style={styles.fill}><IntakeSummary schedules={schedules} form={form} color={text} struck={gone} /></View>
      <Text size={13} weight="strong" color={text}>{t(gone ? "prescription.gone" : "prescription.come")}</Text>
    </View>
  );
}

/** Corrects a line, or fills in what could not be read. */
function LineForm({ over, draft, shown, onChange, onIntakes, onLeave, onDone }: {
  over: string; draft: Draft; shown: Document | null; onChange: (change: Partial<Draft>) => void; onIntakes: () => void; onLeave: () => void; onDone: (line: PrescriptionLine | null) => void;
}) {
  const { t } = useTranslation();
  const colors = useColors();
  const { line, name, dose, schedules } = draft;
  const missing = isUnread(line);
  const doseMg = readDose(dose);
  const ready = !!name.trim() && doseMg !== undefined;
  const submit = () => { if (ready) onDone({ ...line, name: name.trim(), doseMg, schedules, unread: { dose: false, schedules: false } }); };
  return (
    <Screen title={line.name} over={over} leave="close" onLeave={onLeave} footer={<Button disabled={!ready} onPress={submit}>{t("prescription.continue")}</Button>}>
      {missing && <Text size={16} muted style={styles.intro}>{t(line.unread.dose && line.unread.schedules ? "prescription.unread_both" : line.unread.dose ? "prescription.unread_dose" : "prescription.unread_intakes")}</Text>}
      {shown && <DocumentView tall shown={shown} />}
      <Fields>
        <Field label={t("medicine_form.name")} maxLength={200} value={name} onChangeText={(text) => onChange({ name: text })} />
        <Field label={t("medicine_form.dose")} suffix="mg" keyboardType="decimal-pad" maxLength={10} value={dose} onChangeText={(text) => onChange({ dose: text })} />
      </Fields>
      <NameSuggestions name={name} onPick={(known) => onChange({ name: known.name, ...(known.dose && { dose: known.dose }), ...(known.form && { line: { ...line, form: known.form } }) })} />
      {doseMg === undefined && <Text accessibilityRole="alert" size={15} color={colors.danger.text}>{t("medicine_form.invalid_number")}</Text>}
      <Label>{t(line.unread.schedules ? "medicine_form.when" : "prescription.read")}</Label>
      <Pressable accessibilityRole="button" accessibilityHint={t("prescription.edit")} onPress={onIntakes} style={({ pressed }) => pressed && { opacity: 0.6 }}>
        <Card style={styles.head}>
          <View style={styles.fill}><IntakeSummary schedules={schedules} form={line.form} icons /></View>
          <ChevronRight size={18} color={colors.muted} strokeWidth={2.2} />
        </Card>
      </Pressable>
      <Button kind="text" onPress={() => onDone(unchangedLine(line))}>{t(line.current ? "prescription.leave_as_is" : "prescription.do_not_add")}</Button>
    </Screen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  plain: { fontWeight: "400" },
  intro: { marginHorizontal: 6 },
  document: { gap: 6 },
  hint: { marginHorizontal: 6 },
  file: { flexDirection: "row", alignItems: "center", gap: 12, padding: 16 },
  section: { gap: 16 },
  row: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 56, paddingLeft: 16, paddingRight: 6 },
  absent: { paddingHorizontal: 16, paddingVertical: 10, gap: 4 },
  choice: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  absentName: { flexGrow: 1, flexShrink: 1, flexBasis: 110 },
  segments: { flexGrow: 1, flexBasis: 190, maxWidth: 230 },
  changed: { paddingTop: 6, gap: 8 },
  head: { flexDirection: "row", alignItems: "center", gap: 8 },
  moment: { gap: 6 },
  change: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, paddingVertical: 10 },
});
