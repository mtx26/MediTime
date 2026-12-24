import { today } from "@meditime/client";
import { useQuery } from "@tanstack/react-query";
import { Printer } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { queries, useErrorText } from "@/lib/client";
import { useFormat } from "@/lib/format";
import { moments } from "@/shell/moments";
import type { Medicine } from "./MedicineDialog";

/**
 * The list of medicines on paper, or as a PDF: the browser makes both, with the fonts of
 * every language, and nothing leaves the device.
 */
export function PrintMedicines({ calendar, onClose }: { calendar: { id: string; name: string }; onClose: () => void }) {
  const { t } = useTranslation();
  const errorText = useErrorText();
  const { data, error } = useQuery(queries.medicines(calendar.id));
  const [idle, setIdle] = useState(false);
  const now = today();
  const format = useFormat();
  const taken = (medicine: Medicine) => format.intakeLines(medicine.schedules).length > 0;
  // The browser names the file after the page.
  useEffect(() => {
    const title = document.title;
    document.title = `${calendar.name} ${now}`;
    return () => { document.title = title; };
  }, [calendar.name, now]);
  return (
    <>
      <Dialog open onOpenChange={onClose}>
        <DialogContent>
          <DialogHeader><DialogTitle>{t("print.title")}</DialogTitle><DialogDescription>{t("print.text")}</DialogDescription></DialogHeader>
          <label className="flex cursor-pointer items-center gap-4">
            <span className="min-w-0 flex-1"><strong className="block">{t("print.idle")}</strong><span className="text-sm text-muted-foreground">{t("print.idle_text")}</span></span>
            <Switch checked={idle} onCheckedChange={setIdle} />
          </label>
          {error && !data && <p role="alert" className="text-sm text-destructive">{errorText(error)}</p>}
          <DialogFooter>
            <Button variant="outline" onClick={onClose}>{t("cancel")}</Button>
            <Button disabled={!data} onClick={() => window.print()}><Printer />{t("print.create")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {data && createPortal(<Sheet name={calendar.name} medicines={data.filter(taken)} idle={idle ? data.filter((medicine) => !taken(medicine)) : []} />, document.body)}
    </>
  );
}

function Sheet({ name, medicines, idle }: { name: string; medicines: Medicine[]; idle: Medicine[] }) {
  const { t } = useTranslation();
  const format = useFormat();
  return (
    <article className="print-sheet hidden text-[11pt] print:block" aria-hidden>
      <h1 className="text-[20pt] font-extrabold break-words">{name}</h1>
      <p className="mb-5 text-muted-foreground">{t("print.on", { date: format.longDate(today()) })}</p>
      {medicines.length > 0 ? <List medicines={medicines} /> : <p>{t("intakes.none")}</p>}
      {idle.length > 0 && <><h2 className="mt-6 mb-1 text-[13pt] font-bold">{t("print.idle")}</h2><List medicines={idle} /></>}
      <p className="mt-6 border-t pt-2 text-[9pt] text-muted-foreground">{t("print.notice")}</p>
    </article>
  );
}

function List({ medicines }: { medicines: Medicine[] }) {
  const { t } = useTranslation();
  const format = useFormat();
  return (
    <table className="w-full border-collapse text-left align-top">
      <thead><tr className="border-b-2 text-[9pt]"><th className="w-1/3 py-1.5">{t("medicine_list.medicine")}</th><th className="w-1/6 py-1.5">{t("medicine_form.dose")}</th><th className="py-1.5">{t("medicine_list.intakes")}</th></tr></thead>
      <tbody>
        {medicines.map((medicine) => (
          <tr key={medicine.id} className="break-inside-avoid border-b align-top">
            <td className="py-2 pr-3 font-bold break-words">{medicine.name}</td>
            <td className="py-2 pr-3">{format.dose(medicine.doseMg)}</td>
            <td className="py-2"><Intakes medicine={medicine} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Intakes({ medicine }: { medicine: Medicine }) {
  const { t } = useTranslation();
  const format = useFormat();
  const taken = moments.flatMap(({ id }) => {
    const lines = format.intakeLines(medicine.schedules.filter((s) => s.timeOfDay === id));
    return lines.length > 0 ? [{ id, lines }] : [];
  });
  if (taken.length === 0) return <span className="text-muted-foreground">{t("intakes.none")}</span>;
  return (
    <ul>
      {taken.map(({ id, lines }) => (
        <li key={id}><strong>{t(id)}</strong>{t("intake_editor.colon")}{lines[0]}{lines.slice(1).map((line, i) => <span key={i} className="block pl-4">+ {line}</span>)}</li>
      ))}
    </ul>
  );
}
