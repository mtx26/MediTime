import { type Schedule } from "@meditime/client";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, FileText, Plus, ScanLine, Trash2 } from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { mutations, queries, useAction, useErrorText } from "@/lib/client";
import { useFormat } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Field } from "@/shell/Field";
import type { Moment } from "@/shell/moments";
import { BoxScanner } from "./BoxScanner";
import { IntakeEditor } from "./IntakeEditor";
import { IntakeSummary } from "./IntakeSummary";

export type IntakeSchedule = Schedule & { timeOfDay: Moment };
export type Medicine = {
  id: string; name: string; doseMg: number | null; boxCapacity: number; stockAlertThreshold: number;
  fmdCode: string | null; stock: number; schedules: IntakeSchedule[];
};
type Draft = { name: string; dose: string; box: string; stock: string; threshold: string; fmdCode: string | null; schedules: IntakeSchedule[] };

/** A number as the person would type it. */
export const typed = (value: number, language: string) => String(value).replace(".", (1.5).toLocaleString(language).charAt(1));

/** An empty field is `empty`; undefined when what is typed is not acceptable. */
function numberIn<E>(text: string, empty: E, accepts: (value: number) => boolean): number | E | undefined {
  if (!text.trim()) return empty;
  const value = Number(text.trim().replace(",", "."));
  return Number.isFinite(value) && accepts(value) ? value : undefined;
}
/** Strength of a tablet: undefined when it is not one. */
export const readDose = (text: string) => numberIn(text, null, (v) => v > 0 && v <= 100_000 && decimals(v, 3));
const decimals = (value: number, count: number) => Math.abs(value * 10 ** count - Math.round(value * 10 ** count)) < 1e-6;
const count = (value: number) => Number.isInteger(value) && value >= 0 && value <= 10_000;

/** Adds a medicine (found by name, by its box, or by hand), or changes one. */
export function MedicineDialog({ calendarId, medicine, scan = false, onClose }: { calendarId: string; medicine: Medicine | null; scan?: boolean; onClose: () => void }) {
  const { i18n } = useTranslation();
  const plain = (value: number) => typed(value, i18n.language);
  const [draft, setDraft] = useState<Draft | null>(medicine && {
    name: medicine.name, dose: medicine.doseMg === null ? "" : plain(medicine.doseMg), box: medicine.boxCapacity ? String(medicine.boxCapacity) : "",
    stock: plain(medicine.stock), threshold: medicine.stockAlertThreshold ? String(medicine.stockAlertThreshold) : "", fmdCode: medicine.fmdCode, schedules: medicine.schedules,
  });
  const [step, setStep] = useState<"form" | "intakes">("form");
  const [scanning, setScanning] = useState(scan);
  const pick = (found: { name: string; dose: string; fmdCode: string | null }) => setDraft({ box: "", stock: "", threshold: "", schedules: [], ...found });
  // An accidental click beside the window must not lose what was typed.
  const keep = (event: Event) => { if (draft) event.preventDefault(); };
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent aria-describedby={undefined} onInteractOutside={keep} onEscapeKeyDown={keep} className={step === "intakes" ? "sm:max-w-4xl" : "sm:max-w-2xl"}>
        {!draft
          ? scanning
            ? <BoxScanner onSearch={() => setScanning(false)} onByHand={(fmdCode) => pick({ name: "", dose: "", fmdCode })} onFound={(item) => pick({ name: item.name ?? "", dose: doseIn(item.dose), fmdCode: item.fmdCode })} />
            : <Search onPick={pick} onScan={() => setScanning(true)} />
          : step === "intakes"
            ? <IntakeEditor name={draft.name} schedules={draft.schedules} onCancel={() => setStep("form")} onDone={(schedules) => { setDraft({ ...draft, schedules }); setStep("form"); }} />
            : <Form calendarId={calendarId} medicine={medicine} initialStock={medicine ? plain(medicine.stock) : ""} draft={draft} onChange={(change) => setDraft({ ...draft, ...change })} onIntakes={() => setStep("intakes")} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function Form({ calendarId, medicine, initialStock, draft, onChange, onIntakes, onClose }: {
  calendarId: string; medicine: Medicine | null; initialStock: string; draft: Draft; onChange: (change: Partial<Draft>) => void; onIntakes: () => void; onClose: () => void;
}) {
  const { t } = useTranslation();
  const create = useAction(mutations.createMedicine(calendarId));
  const update = useAction(mutations.updateMedicine(calendarId));
  const changeStock = useAction(mutations.changeStock(calendarId));
  const remove = useAction(mutations.deleteMedicine(calendarId));
  const restore = useAction(mutations.restoreMedicine(calendarId));

  const dose = readDose(draft.dose);
  const box = numberIn(draft.box, 0, count);
  const threshold = numberIn(draft.threshold, 0, count);
  // A stock can be negative when intakes were counted without a refill: only a change is checked.
  const stockChanged = draft.stock !== initialStock;
  const stock = stockChanged ? numberIn(draft.stock, 0, (v) => v >= 0 && v <= 9999 && decimals(v, 2)) : (medicine?.stock ?? 0);
  const busy = create.isPending || update.isPending || changeStock.isPending || remove.isPending;
  const valid = draft.name.trim() && dose !== undefined && box !== undefined && threshold !== undefined && stock !== undefined;
  const invalid = (value: unknown) => (value === undefined ? t("medicine_form.invalid_number") : null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!valid || busy) return;
    const values = { name: draft.name.trim(), doseMg: dose, boxCapacity: box, stockAlertThreshold: threshold, fmdCode: draft.fmdCode, schedules: draft.schedules.map(({ timeOfDay, intervalDays, tabletCount, startDate, endDate }) => ({ timeOfDay, intervalDays, tabletCount, startDate, endDate })) };
    try {
      if (!medicine) await create.mutateAsync({ ...values, stock: stock || undefined });
      else {
        // The stock last: it is sent as a difference, and must not be added twice if the rest has to be tried again.
        await update.mutateAsync({ medicineId: medicine.id, ...values });
        const delta = Math.round((stock - medicine.stock) * 100) / 100;
        if (stockChanged && delta) await changeStock.mutateAsync({ medicineId: medicine.id, reason: "correction", delta });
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
      <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
        <Field label={t("medicine_form.name")} required maxLength={200} value={draft.name} onChange={(e) => onChange({ name: e.target.value })} />
        <Field label={t("medicine_form.dose")} inputMode="decimal" suffix="mg" value={draft.dose} error={invalid(dose)} onChange={(e) => onChange({ dose: e.target.value })} />
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold">{t("medicine_form.when")}</span>
        <button type="button" onClick={onIntakes} className="flex items-center gap-3 rounded-lg border bg-card px-4 py-3.5 text-left shadow-xs outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50">
          <span className="flex-1"><IntakeSummary schedules={draft.schedules} className="text-base" /></span>
          <ChevronRight className="size-4.5 text-muted-foreground" aria-hidden />
        </button>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Field label={t("medicine_form.box")} inputMode="numeric" value={draft.box} error={invalid(box)} onChange={(e) => onChange({ box: e.target.value })} />
        <Field label={t("medicine_form.left")} inputMode="decimal" value={draft.stock} error={invalid(stock)} onChange={(e) => onChange({ stock: e.target.value })} />
        <Field label={t("medicine_form.warn_at")} inputMode="numeric" value={draft.threshold} error={invalid(threshold)} onChange={(e) => onChange({ threshold: e.target.value })} className="col-span-2 sm:col-span-1" />
      </div>
      <p className={cn("-mt-2 text-sm text-muted-foreground", box !== 0 && "hidden")}>{t("medicine_form.untracked_hint")}</p>
      <DialogFooter className="sm:items-center">
        {medicine && <Button type="button" variant="ghost" disabled={busy} onClick={discard} className="text-destructive sm:mr-auto"><Trash2 />{t("calendar_week.delete")}</Button>}
        <Button type="button" variant="outline" onClick={onClose}>{t("cancel")}</Button>
        <Button disabled={busy || !valid}>{medicine ? t("calendar_week.save") : t("medicine_form.add")}</Button>
      </DialogFooter>
    </form>
  );
}

/** The official leaflet, when the reference list knows this box, in the language closest to the page's. */
function Leaflet({ code }: { code: string | null }) {
  const { t, i18n } = useTranslation();
  const { data } = useQuery({ ...queries.catalog(code ?? ""), enabled: !!code });
  const found = data?.find((item) => item.fmdCode === code);
  const url = found && (i18n.language === "de" ? found.leafletUrlDe ?? found.leafletUrlFr : found.leafletUrlFr ?? found.leafletUrlDe) || found?.leafletUrlNl;
  if (!url || !/^https?:\/\//.test(url)) return null;
  return <Button variant="ghost" asChild className="-ml-4 sm:mr-6 sm:ml-0"><a href={url} target="_blank" rel="noreferrer"><FileText />{t("medicine_form.leaflet")}</a></Button>;
}

/** `500 mg` or `1 g` in the reference list; anything else is left for the person to fill in. */
function doseIn(text: string | null) {
  const match = /^(\d+(?:[.,]\d+)?)\s*(mg|g|µg|mcg)$/i.exec(text?.trim() ?? "");
  if (!match) return "";
  const factor = { mg: 1, g: 1000 }[match[2].toLowerCase()] ?? 0.001;
  return String(Number((Number(match[1].replace(",", ".")) * factor).toFixed(3)));
}

function Search({ onPick, onScan }: { onPick: (found: { name: string; dose: string; fmdCode: string | null }) => void; onScan: () => void }) {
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
                  <button type="button" onClick={() => onPick({ name: item.name ?? name, dose, fmdCode: item.fmdCode })} className="flex w-full items-center gap-3 rounded-md px-1 py-2.5 text-left outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset">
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
