import { changesToSave, comparePrescription, type Form, type IntakeSchedule, isUnread, type LineChanges, type Medicine, momentChanges, type PrescriptionLine as Line, readDose, reviewLines, today, typed, unchangedLine } from "@meditime/client";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowRight, Camera, FileText, FileUp, Minus, Pencil, Plus } from "lucide-react";
import { type ChangeEvent, type FormEvent, type ReactNode, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import { mutations, queries, useAction, useErrorText } from "@/lib/client";
import { type Document, DocumentError, documentTypes, readDocument } from "@/lib/document";
import { useFormat } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Confirm } from "@/shell/Confirm";
import { Choice } from "@/shell/controls";
import { MedicineName } from "@/shell/MedicineName";
import { PageHeader } from "@/shell/PageHeader";
import { Failure, Skeleton, Notice } from "@/shell/states";
import { IntakeEditor } from "./IntakeEditor";
import { IntakeSummary } from "./IntakeSummary";
import { MedicineDialog } from "./MedicineDialog";

type Review = { lines: Line[]; absent: Medicine[] };
type Shown = { url: string; name: string; image: boolean };

/** Reads a prescription, shows what it changes, and saves only what the person agrees to. */
export default function Prescription() {
  const { calendarId = "", lng } = useParams();
  const { t } = useTranslation();
  const errorText = useErrorText();
  const navigate = useNavigate();
  const calendar = useQuery(queries.calendar(calendarId));
  const medicines = useQuery(queries.medicines(calendarId));
  const analysis = useMutation(mutations.analyzePrescription());
  const [shown, setShown] = useState<Shown | null>(null);
  const [review, setReview] = useState<Review | null>(null);
  const [byHand, setByHand] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const list = `/${lng}/calendar/${calendarId}/boxes`;

  useEffect(() => () => { if (shown) URL.revokeObjectURL(shown.url); }, [shown]);
  const started = analysis.isPending || !!review?.lines.length;
  useEffect(() => {
    if (!started) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [started]);

  const failed = [calendar, medicines].find((query) => query.isError && !query.data);
  if (failed) return <Failure error={failed.error} onRetry={() => { void calendar.refetch(); void medicines.refetch(); }} />;
  if (!calendar.data || !medicines.data) return <Skeleton><Prescription /></Skeleton>;
  if (calendar.data.role === "viewer") return <Navigate to={list} replace />;

  const read = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    let document: Document;
    try { document = await readDocument(file); } catch (error) {
      toast.error(t(error instanceof DocumentError ? `prescription.${error.reason}` : "errors.internal_error"));
      return;
    }
    setReview(null);
    setShown({ url: URL.createObjectURL(document.safe), name: file.name, image: document.sent.mediaType !== "application/pdf" });
    analysis.mutate(document.sent, {
      onSuccess: async (result) => {
        // Compared with what the calendar holds now, not when the page was opened.
        const known = (await medicines.refetch()).data ?? medicines.data;
        const compared = comparePrescription(result.medicines, known, today());
        setReview({ lines: compared.lines.map((line, key) => ({ ...line, key })), absent: compared.absent });
      },
    });
  };
  const pickers = (
    <>
      <FileButton icon={<Camera />} label={t("prescription.take_photo")} accept="image/*" camera onPick={read} />
      <FileButton icon={<FileUp />} label={t("prescription.choose_file")} accept={documentTypes} outline onPick={read} />
    </>
  );
  const back = { to: list, label: t("medicine_list.title") };

  if (review?.lines.length) {
    return (
      <>
        <ReviewPage
          calendarId={calendarId}
          calendarName={calendar.data.name}
          list={list}
          review={review}
          shown={shown!}
          onChange={setReview}
          onLeave={() => setLeaving(true)}
          change={<FileButton label={t("prescription.change_document")} accept={documentTypes} outline onPick={read} />}
          onSaved={() => navigate(list)}
        />
        {leaving && <Confirm title={t("prescription.leave_title")} action={t("prescription.leave")} keep={t("prescription.stay")} busy={false} onConfirm={() => navigate(list)} onClose={() => setLeaving(false)}>{t("prescription.leave_text")}</Confirm>}
      </>
    );
  }
  const manual = <Button variant="ghost" onClick={() => setByHand(true)}><Pencil />{t("prescription.by_hand")}</Button>;
  return (
    <>
      <PageHeader title={t("prescription.title", { name: calendar.data.name })} back={back} />
      {analysis.isPending || (analysis.isSuccess && !review) ? (
        <div className="mx-auto flex w-full max-w-md flex-col gap-4">
          {shown && <DocumentView shown={shown} />}
          <p role="status" className="flex items-center justify-center gap-3 font-semibold"><Spinner className="size-5 text-primary" />{t("prescription.reading")}</p>
        </div>
      ) : analysis.isError ? (
        <Notice icon={FileText} tone="warning" title={t("prescription.failed")} actions={<>{pickers}{manual}</>}>{errorText(analysis.error)}</Notice>
      ) : review ? (
        <Notice icon={Camera} title={t("prescription.nothing_title")} actions={<>{pickers}{manual}</>}>{t("prescription.nothing_text")}</Notice>
      ) : (
        <Notice icon={FileText} title={t("prescription.start_title")} actions={pickers}>
          <p>{t("prescription.start_text")}</p>
          <p className="mt-2 text-sm">{t("prescription.privacy")}</p>
        </Notice>
      )}
      {byHand && <MedicineDialog calendarId={calendarId} medicine={null} onClose={() => { setByHand(false); void navigate(list); }} />}
    </>
  );
}

function FileButton({ icon, label, accept, camera, outline, onPick }: {
  icon?: ReactNode; label: string; accept: string; camera?: boolean; outline?: boolean; onPick: (event: ChangeEvent<HTMLInputElement>) => void;
}) {
  return (
    <Button variant={outline ? "outline" : "default"} asChild>
      <label className="cursor-pointer focus-within:ring-[3px] focus-within:ring-ring/50">
        {icon}{label}
        <input type="file" accept={accept} capture={camera ? "environment" : undefined} className="sr-only" onChange={onPick} />
      </label>
    </Button>
  );
}

function DocumentView({ shown, small }: { shown: Shown; small?: boolean }) {
  const { t } = useTranslation();
  return (
    <a href={shown.url} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-xl border bg-slot outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
      {shown.image
        ? <img src={shown.url} alt={t("prescription.yours")} className={cn("max-h-48 w-full object-cover object-top", !small && "lg:max-h-[65dvh] lg:object-contain")} />
        : <span className="flex items-center gap-3 px-4 py-5"><FileText className="size-6 shrink-0 text-primary" aria-hidden /><span className="min-w-0 truncate font-semibold">{shown.name}</span></span>}
      <span className="block border-t bg-card px-4 py-2 text-sm text-muted-foreground">{t("prescription.enlarge")}</span>
    </a>
  );
}

function ReviewPage({ calendarId, calendarName, list, review, shown, change, onChange, onLeave, onSaved }: {
  calendarId: string; calendarName: string; list: string; review: Review; shown: Shown; change: ReactNode;
  onChange: (review: Review) => void; onLeave: () => void; onSaved: () => void;
}) {
  const { t } = useTranslation();
  const format = useFormat();
  const save = useAction(mutations.changeMedicines(calendarId));
  const [editing, setEditing] = useState<number | null>(null);
  const [removed, setRemoved] = useState<string[]>([]);
  const { lines, absent } = review;
  const compared = reviewLines(lines);
  const { added, changed, same } = compared;
  const nothing = !added.length && !changed.length && !removed.length;

  // What could not be read is asked first, one medicine at a time.
  const incomplete = lines.find(isUnread);
  const open = incomplete ?? lines.find((line) => line.key === editing);
  const replace = (key: number, next: Line | null) => {
    setEditing(null);
    onChange({ ...review, lines: lines.flatMap((line) => (line.key !== key ? [line] : next ? [next] : [])) });
  };

  const submit = () => save.mutate(changesToSave(compared, removed), { onSuccess: () => { toast.success(t("prescription.saved")); onSaved(); } });

  const counts = [["added", added.length], ["changed", changed.length], ["removed", removed.length]] as const;
  const summary = counts.filter(([, count]) => count > 0).map(([key, count]) => t(`prescription.count_${key}`, { count })).join(", ");
  return (
    <>
      <PageHeader
        title={t("prescription.changes")}
        text={nothing ? t("prescription.no_change") : `${summary}. ${t("prescription.not_saved")}`}
        back={{ to: list, label: t("prescription.title", { name: calendarName }), onClick: (event) => { event.preventDefault(); onLeave(); } }}
      >
        {change}
        <Button className="hidden sm:inline-flex" disabled={nothing || save.isPending} onClick={submit}>{t("prescription.save")}</Button>
      </PageHeader>
      <div className="grid gap-6 *:min-w-0 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] lg:items-start">
        <section className="flex flex-col gap-2 lg:sticky lg:top-6"><h2 className="font-bold">{t("prescription.yours")}</h2><DocumentView shown={shown} /></section>
        <div className="flex flex-col gap-6">
          <Section title={t("prescription.new")} items={added} onEdit={setEditing} />
          <Section title={t("prescription.changed")} items={changed} onEdit={setEditing} />
          {same.length > 0 && (
            <section className="flex flex-col gap-2">
              <h2 className="font-bold">{t("prescription.same")}</h2>
              <ul className="divide-y rounded-xl border bg-card shadow-xs">
                {same.map(({ line }) => <li key={line.key} className="flex items-center gap-3 px-4 py-2"><Name line={line} /><Edit line={line} onEdit={setEditing} /></li>)}
              </ul>
            </section>
          )}
          {absent.length > 0 && (
            <section className="flex flex-col gap-2">
              <h2 className="font-bold">{t("prescription.absent")}</h2>
              <ul className="divide-y rounded-xl border bg-card shadow-xs">
                {absent.map((medicine) => {
                  const gone = removed.includes(medicine.id);
                  return (
                    <li key={medicine.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
                      <p className="min-w-0 flex-1 basis-32 break-words"><strong>{medicine.name}</strong> <span className="text-sm text-muted-foreground">{format.dose(medicine.doseMg)}</span></p>
                      <Choice
                        label={medicine.name}
                        value={gone ? "remove" : "keep"}
                        onChange={(id) => setRemoved(id === "keep" ? removed.filter((other) => other !== medicine.id) : [...new Set([...removed, medicine.id])])}
                        options={[{ id: "keep", label: t("prescription.keep") }, { id: "remove", label: t("calendar_week.delete") }]}
                      />
                      {gone && <p className="w-full text-sm text-destructive">{t("prescription.will_delete")}</p>}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>
      </div>
      {/* On a phone, everything is read before the button is reached. */}
      <Button size="lg" className="sticky bottom-4 shadow-lg sm:hidden" disabled={nothing || save.isPending} onClick={submit}>{t("prescription.save")}</Button>
      {open && <LineDialog key={open.key} line={open} document={<DocumentView small shown={shown} />} onDone={(next) => replace(open.key, next)} onClose={() => setEditing(null)} />}
    </>
  );
}

function Name({ line }: { line: Line }) {
  const format = useFormat();
  const { t } = useTranslation();
  const before = line.current;
  return (
    <p className="min-w-0 flex-1 break-words">
      <strong>{line.name}</strong>{" "}
      <span className="text-sm">
        {before && before.doseMg !== line.doseMg && <><s className="text-muted-foreground">{format.dose(before.doseMg) || t("prescription.no_dose")}</s> <ArrowRight className="inline size-3.5" aria-hidden /> </>}
        {format.dose(line.doseMg) || (before && before.doseMg !== null ? t("prescription.no_dose") : "")}
      </span>
    </p>
  );
}

function Edit({ line, onEdit }: { line: Line; onEdit: (key: number) => void }) {
  const { t } = useTranslation();
  return <Button variant="ghost" size="icon" aria-label={t("medicine_form.edit", { name: line.name })} onClick={() => onEdit(line.key)}><Pencil className="text-primary" /></Button>;
}

function Section({ title, items, onEdit }: { title: string; items: LineChanges[]; onEdit: (key: number) => void }) {
  const { t } = useTranslation();
  if (items.length === 0) return null;
  return (
    <section className="flex flex-col gap-2">
      <h2 className="font-bold">{title}</h2>
      <ul className="flex flex-col gap-3">
        {items.map((item) => {
          const { line } = item, { touched, still } = momentChanges(item);
          return (
            <li key={line.key} className="flex flex-col gap-2 rounded-xl border bg-card p-4 shadow-xs">
              <div className="flex items-center gap-3"><Name line={line} /><Edit line={line} onEdit={onEdit} /></div>
              {touched.map(({ moment, before, after }) => (
                <div key={moment} className="flex flex-col gap-1.5">
                  {before.length > 0 && <Change gone schedules={before} form={line.form} />}
                  {after.length > 0 && <Change schedules={after} form={line.form} />}
                </div>
              ))}
              {!line.schedules.length && !touched.length && <p className="text-sm text-muted-foreground">{t("intakes.none")}</p>}
              {still.length > 0 && <p className="text-sm text-muted-foreground">{t("prescription.still", { moments: still.map((moment) => t(moment)).join(", ") })}</p>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Change({ gone, schedules, form }: { gone?: boolean; schedules: IntakeSchedule[]; form?: Form }) {
  const { t } = useTranslation();
  const Icon = gone ? Minus : Plus;
  return (
    <div className={cn("flex items-center gap-3 rounded-lg px-3 py-2.5", gone ? "bg-red-50 text-red-800 dark:bg-red-950/50 dark:text-red-200" : "bg-green-50 text-green-900 dark:bg-green-950/50 dark:text-green-200")}>
      <Icon className="size-4 shrink-0" aria-hidden />
      <span className={cn("min-w-0 flex-1", gone && "line-through")}><IntakeSummary schedules={schedules} form={form} /></span>
      <span className="text-xs font-bold">{t(gone ? "prescription.gone" : "prescription.come")}</span>
    </div>
  );
}

/** Corrects a line, or fills in what could not be read. */
function LineDialog({ line, document, onDone, onClose }: { line: Line; document: ReactNode; onDone: (line: Line | null) => void; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const [name, setName] = useState(line.name);
  const [dose, setDose] = useState(line.doseMg === null ? "" : typed(line.doseMg, i18n.language));
  const [schedules, setSchedules] = useState(line.schedules);
  const [form, setForm] = useState(line.form);
  const [intakes, setIntakes] = useState(false);
  const missing = isUnread(line);
  const doseMg = readDose(dose);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (name.trim() && doseMg !== undefined) onDone({ ...line, name: name.trim(), form, doseMg, schedules, unread: { dose: false, schedules: false } });
  };
  const back = unchangedLine(line);
  const keep = (event: Event) => event.preventDefault();
  const [leaving, setLeaving] = useState(false);
  const changed = name !== line.name || form !== line.form || schedules !== line.schedules || dose !== (line.doseMg === null ? "" : typed(line.doseMg, i18n.language));
  // Escape, the cross and Cancel: one step back first, never what was typed without asking; a line to complete is answered with its buttons.
  const leave = () => { if (intakes) setIntakes(false); else if (!missing) { if (changed) setLeaving(true); else onClose(); } };
  return (
    <Dialog open onOpenChange={leave}>
      <DialogContent showCloseButton={!missing} onInteractOutside={keep} className={intakes ? "sm:max-w-4xl" : "sm:max-w-xl"} {...(missing ? {} : { "aria-describedby": undefined })}>
        {intakes ? <IntakeEditor name={name} form={form ?? "tablet"} schedules={schedules} onCancel={() => setIntakes(false)} onDone={(next) => { setSchedules(next); setIntakes(false); }} /> : (
          <form onSubmit={submit} className="flex min-w-0 flex-col gap-4">
            <DialogHeader>
              <DialogTitle className="break-words">{t(missing ? "prescription.complete" : "medicine_form.edit", { name: line.name })}</DialogTitle>
              {missing && <DialogDescription>{t(line.unread.dose && line.unread.schedules ? "prescription.unread_both" : line.unread.dose ? "prescription.unread_dose" : "prescription.unread_intakes")}</DialogDescription>}
            </DialogHeader>
            {missing && document}
            <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
              <MedicineName
                labels={{ name: t("medicine_form.name"), dose: t("medicine_form.dose") }} name={name} dose={dose} onName={setName} onDose={setDose}
                onPick={(known) => { setName(known.name); if (known.dose) setDose(typed(Number(known.dose), i18n.language)); setForm(known.form); }}
                nameField={{ required: true, maxLength: 200 }} doseField={{ inputMode: "decimal", suffix: "mg", autoFocus: line.unread.dose, error: doseMg === undefined ? t("medicine_form.invalid_number") : null }}
              />
            </div>
            <div className="flex items-center gap-3 rounded-lg border bg-card px-4 py-3">
              <div className="min-w-0 flex-1"><p className="text-sm text-muted-foreground">{t(line.unread.schedules ? "medicine_form.when" : "prescription.read")}</p><IntakeSummary schedules={schedules} form={form} className="text-base" /></div>
              <Button type="button" variant="outline" onClick={() => setIntakes(true)}>{t("prescription.edit")}</Button>
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" className="sm:mr-auto" onClick={() => onDone(back)}>{t(back ? "prescription.leave_as_is" : "prescription.do_not_add")}</Button>
              {!missing && <Button type="button" variant="outline" onClick={leave}>{t("cancel")}</Button>}
              <Button disabled={!name.trim() || doseMg === undefined}>{t("prescription.continue")}</Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
      {leaving && <Confirm title={t("prescription.leave_title")} action={t("prescription.leave")} keep={t("prescription.stay")} busy={false} onConfirm={onClose} onClose={() => setLeaving(false)}>{t("medicine_form.leave_text", { name: name.trim() || line.name })}</Confirm>}
    </Dialog>
  );
}
