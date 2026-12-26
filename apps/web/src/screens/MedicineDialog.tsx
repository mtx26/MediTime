import { doseIn, draftOf, formIn, forms, leafletUrl, type Medicine, type MedicineDraft, type Form as MedicineForm, newDraft, readDraft, withForm } from "@meditime/client";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, FileText, Plus, ScanLine, Trash2 } from "lucide-react";
import { type FormEvent, useEffect, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { mutations, queries, useAction, useErrorText } from "@/lib/client";
import { useFormat, useUnitSuffix } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Confirm } from "@/shell/Confirm";
import { Field } from "@/shell/Field";
import { MedicineName } from "@/shell/MedicineName";
import { BoxScanner } from "./BoxScanner";
import { IntakeEditor } from "./IntakeEditor";
import { IntakeSummary } from "./IntakeSummary";

/** Adds a medicine (found by name, by its box, or by hand), or changes one. */
export function MedicineDialog({ calendarId, medicine, scan = false, onClose }: { calendarId: string; medicine: Medicine | null; scan?: boolean; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const [draft, setDraft] = useState(medicine && draftOf(medicine, i18n.language));
  const [step, setStep] = useState<"form" | "intakes">("form");
  const [scanning, setScanning] = useState(scan);
  const [leaving, setLeaving] = useState(false);
  const pick = (found: Found) => setDraft(newDraft(found));
  // An accidental click beside the window must not lose what was typed.
  const keep = (event: Event) => { if (draft) event.preventDefault(); };
  const changed = !!draft && (!medicine || JSON.stringify(draft) !== JSON.stringify(draftOf(medicine, i18n.language)));
  // Escape, the cross and Cancel leave the same way: one step back first, and never what was typed without asking.
  const leave = () => (step === "intakes" ? setStep("form") : changed ? setLeaving(true) : onClose());
  return (
    <Dialog open onOpenChange={leave}>
      <DialogContent aria-describedby={undefined} onInteractOutside={keep} className={step === "intakes" ? "sm:max-w-4xl" : "sm:max-w-2xl"}>
        {!draft
          ? scanning
            ? <BoxScanner onSearch={() => setScanning(false)} onByHand={(fmdCode) => pick({ name: "", dose: "", fmdCode })} onFound={(item) => pick({ name: item.name ?? "", dose: doseIn(item.dose), fmdCode: item.fmdCode, form: formIn(item.pharmaceuticalForm) })} />
            : <Search onPick={pick} onScan={() => setScanning(true)} />
          : step === "intakes"
            ? <IntakeEditor name={draft.name} form={draft.form} schedules={draft.schedules} onCancel={() => setStep("form")} onDone={(schedules) => { setDraft({ ...draft, schedules }); setStep("form"); }} />
            : <Form calendarId={calendarId} medicine={medicine} draft={draft} onChange={(change) => setDraft({ ...draft, ...change })} onIntakes={() => setStep("intakes")} onCancel={leave} onClose={onClose} />}
      </DialogContent>
      {leaving && <Confirm title={t("prescription.leave_title")} action={t("prescription.leave")} keep={t("prescription.stay")} busy={false} onConfirm={onClose} onClose={() => setLeaving(false)}>{t("medicine_form.leave_text", { name: draft?.name || t("medicine_form.new") })}</Confirm>}
    </Dialog>
  );
}

/** What the search or the box gives of a medicine; the form is a tablet when nothing tells it. */
type Found = { name: string; dose: string; fmdCode: string | null; form?: MedicineForm };

function Form({ calendarId, medicine, draft, onChange, onIntakes, onCancel, onClose }: {
  calendarId: string; medicine: Medicine | null; draft: MedicineDraft; onChange: (change: Partial<MedicineDraft>) => void; onIntakes: () => void; onCancel: () => void; onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const formId = useId();
  const unit = useUnitSuffix()(draft.form);
  const create = useAction(mutations.createMedicine(calendarId));
  const update = useAction(mutations.updateMedicine(calendarId));
  const changeStock = useAction(mutations.changeStock(calendarId));
  const remove = useAction(mutations.deleteMedicine(calendarId));
  const restore = useAction(mutations.restoreMedicine(calendarId));

  const { dose, box, threshold, stock, stockDelta, values } = readDraft(draft, medicine, i18n.language);
  const busy = create.isPending || update.isPending || changeStock.isPending || remove.isPending;
  const invalid = (value: unknown) => (value === undefined ? t("medicine_form.invalid_number") : null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!values || busy) return;
    try {
      if (!medicine) await create.mutateAsync({ ...values, stock: stock || undefined });
      else {
        // The stock last: it is sent as a difference, and must not be added twice if the rest has to be tried again.
        await update.mutateAsync({ medicineId: medicine.id, ...values });
        if (stockDelta) await changeStock.mutateAsync({ medicineId: medicine.id, reason: "correction", delta: stockDelta });
      }
      onClose();
    } catch { /* Already told by useAction; the form stays open to try again. */ }
  };
  const discard = () => remove.mutate(medicine!.id, {
    onSuccess: () => {
      toast.success(t("medicine_form.deleted", { name: medicine!.name }), { action: { label: t("cancel"), onClick: () => restore.mutate(medicine!.id) } });
      onClose();
    },
  });

  return (
    <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-5">
      <DialogHeader className="flex-row flex-wrap items-center">
        <DialogTitle className="min-w-0 flex-1 basis-48 break-words">{medicine ? t("medicine_form.edit", { name: medicine.name }) : t("medicine_list.add")}</DialogTitle>
        <Leaflet code={draft.fmdCode} />
      </DialogHeader>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-[2fr_1fr_1fr]">
        <MedicineName label={t("medicine_form.name")} required maxLength={200} value={draft.name} onChange={(name) => onChange({ name })} onPick={(known) => onChange({ ...(known.form ? withForm(draft, known.form) : {}), name: known.name, fmdCode: known.fmdCode, ...(known.dose && { dose: known.dose }) })} className="col-span-2 sm:col-span-1" />
        <div className="flex min-w-0 flex-col gap-1.5">
          <label htmlFor={formId} className="text-sm font-semibold">{t("medicine_form.form")}</label>
          <Select value={draft.form} onValueChange={(form: MedicineForm) => onChange(withForm(draft, form))}>
            <SelectTrigger id={formId} className="w-full rounded-lg bg-card text-base data-[size=default]:h-11"><SelectValue /></SelectTrigger>
            <SelectContent>{forms.map((form) => <SelectItem key={form} value={form}>{t(`forms.${form}`)}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <Field label={t("medicine_form.dose")} inputMode="decimal" suffix="mg" value={draft.dose} error={invalid(dose)} onChange={(e) => onChange({ dose: e.target.value })} />
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold">{t("medicine_form.when")}</span>
        <button type="button" onClick={onIntakes} className="flex items-center gap-3 rounded-lg border bg-card px-4 py-3.5 text-left shadow-xs outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50">
          <span className="flex-1"><IntakeSummary schedules={draft.schedules} form={draft.form} className="text-base" /></span>
          <ChevronRight className="size-4.5 text-muted-foreground" aria-hidden />
        </button>
      </div>
      <label className="flex cursor-pointer items-center gap-4">
        <span className="min-w-0 flex-1"><strong className="block text-sm font-semibold">{t("medicine_form.in_pillbox")}</strong><span className="text-sm text-muted-foreground">{t("medicine_form.in_pillbox_hint")}</span></span>
        <Switch checked={draft.inPillbox} onCheckedChange={(inPillbox) => onChange({ inPillbox })} />
      </label>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label={t("medicine_form.box")} suffix={unit} inputMode="numeric" value={draft.box} error={invalid(box)} onChange={(e) => onChange({ box: e.target.value })} />
        <Field label={t("medicine_form.left")} suffix={unit} inputMode="decimal" value={draft.stock} error={invalid(stock)} onChange={(e) => onChange({ stock: e.target.value })} />
        <Field label={t("medicine_form.warn_at")} suffix={unit} inputMode="numeric" value={draft.threshold} error={invalid(threshold)} onChange={(e) => onChange({ threshold: e.target.value })} />
      </div>
      <p className={cn("-mt-2 text-sm text-muted-foreground", box !== 0 && "hidden")}>{t("medicine_form.untracked_hint")}</p>
      <DialogFooter className="sm:items-center">
        {medicine && <Button type="button" variant="ghost" disabled={busy} onClick={discard} className="text-destructive sm:mr-auto"><Trash2 />{t("calendar_week.delete")}</Button>}
        <Button type="button" variant="outline" onClick={onCancel}>{t("cancel")}</Button>
        <Button disabled={busy || !values}>{medicine ? t("calendar_week.save") : t("medicine_form.add")}</Button>
      </DialogFooter>
    </form>
  );
}

/** The official leaflet, when the reference list knows this box, in the language closest to the page's. */
function Leaflet({ code }: { code: string | null }) {
  const { t, i18n } = useTranslation();
  const { data } = useQuery({ ...queries.catalog(code ?? ""), enabled: !!code });
  const url = leafletUrl(data, code, i18n.language);
  if (!url) return null;
  return <Button variant="ghost" asChild className="-ml-4 sm:mr-6 sm:ml-0"><a href={url} target="_blank" rel="noreferrer"><FileText />{t("medicine_form.leaflet")}</a></Button>;
}

function Search({ onPick, onScan }: { onPick: (found: Found) => void; onScan: () => void }) {
  const { t } = useTranslation();
  const format = useFormat();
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
  return (
    <form className="flex flex-col gap-4" onSubmit={(event) => { event.preventDefault(); if (name) onPick({ name, dose: "", fmdCode: null }); }}>
      <DialogHeader><DialogTitle>{t("medicine_list.add")}</DialogTitle></DialogHeader>
      <Field label={t("medicine_form.search")} autoFocus autoComplete="off" maxLength={100} value={text} onChange={(e) => setText(e.target.value)} />
      <div aria-live="polite" className="max-h-80 overflow-y-auto empty:hidden">
        {settled && catalog.error && <p className="text-sm text-destructive">{errorText(catalog.error)}</p>}
        {settled && catalog.data?.length === 0 && <p className="text-sm text-muted-foreground">{t("medicine_form.not_found")}</p>}
        {name.length >= 2 && catalog.data && catalog.data.length > 0 && (
          <ul className="divide-y">
            {catalog.data.map((item) => {
              const dose = doseIn(item.dose);
              return (
                <li key={item.id}>
                  <button type="button" onClick={() => onPick({ name: item.name ?? name, dose, fmdCode: item.fmdCode, form: formIn(item.pharmaceuticalForm) })} className="flex w-full items-center gap-3 rounded-md px-1 py-2.5 text-left outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset">
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold break-words">{item.name}</span>
                      <span className="block text-sm text-muted-foreground">{[dose ? format.dose(Number(dose)) : item.dose, item.packaging].filter(Boolean).join(" · ")}</span>
                    </span>
                    <ChevronRight className="size-4.5 text-muted-foreground" aria-hidden />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <div className="flex flex-wrap justify-between gap-2">
        <Button type="button" variant="secondary" onClick={onScan}><ScanLine />{t("scan.title")}</Button>
        {name && <Button type="submit" variant="outline" className="h-auto min-h-10 py-2 whitespace-normal"><Plus />{t("medicine_form.add_by_hand", { name })}</Button>}
      </div>
    </form>
  );
}
