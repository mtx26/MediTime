import { type Medicine, today } from "@meditime/client";
import { useQuery } from "@tanstack/react-query";
import { Camera, ChevronRight, Plus, ScanLine } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { mutations, queries, useAction } from "@/lib/client";
import { useFormat } from "@/lib/format";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/shell/PageHeader";
import { Tour } from "@/shell/Tour";
import { Failure, Skeleton, useSkeleton } from "@/shell/states";
import { NoMedicines } from "./NoMedicines";
import { Trash } from "@/shell/Trash";
import { IntakeSummary } from "./IntakeSummary";
import { MedicineDialog } from "./MedicineDialog";
import { useCoverage, useRefill } from "./stock";

const columns = "lg:grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1.6fr)_minmax(0,1.2fr)_7rem_13.5rem] lg:items-center lg:gap-5";

export default function Medicines() {
  const { calendarId = "", lng } = useParams();
  const { t } = useTranslation();
  const calendar = useQuery(queries.calendar(calendarId));
  const medicines = useQuery(queries.medicines(calendarId));
  const coverage = useCoverage(calendar.data);
  const byPillbox = calendar.data?.stockDecrement === "pillbox";
  const history = useQuery({ ...queries.pillboxHistory(calendarId), enabled: byPillbox });
  const [params] = useSearchParams();
  // An empty calendar leads here with what the person chose to do first.
  const skeleton = useSkeleton();
  // The form waits for the page itself.
  const [open, setOpen] = useState<Medicine | "new" | "scan" | null>(() => { const add = params.get("add"); return !skeleton && (add === "new" || add === "scan") ? add : null; });

  const failed = [calendar, medicines].find((query) => query.isError && !query.data);
  if (failed) return <Failure error={failed.error} onRetry={() => { void calendar.refetch(); void medicines.refetch(); }} />;
  if (!calendar.data || !medicines.data) return <Skeleton><Medicines /></Skeleton>;

  const canEdit = calendar.data.role !== "viewer";
  const imports = <Button variant="outline" asChild data-tour="prescription"><Link to="../prescription" relative="path"><Camera />{t("prescription.import")}</Link></Button>;
  return (
    <>
      <PageHeader title={t("medicine_list.title")} back={{ to: `/${lng}/calendar/${calendarId}`, label: calendar.data.name }}>{medicines.data.length > 0 && canEdit && <><Button variant="outline" data-tour="scan" onClick={() => setOpen("scan")}><ScanLine />{t("scan.title")}</Button>{imports}<Button data-tour="add" onClick={() => setOpen("new")}><Plus />{t("medicine_list.add")}</Button></>}</PageHeader>
      <Tour page="boxes" />
      {medicines.data.length === 0
        ? <NoMedicines canEdit={canEdit} boxes="." onAdd={setOpen} />
        : (
          <div className="overflow-hidden rounded-xl border bg-card shadow-xs">
            <div aria-hidden className={cn("hidden border-b bg-slot px-5 py-3 text-xs font-semibold text-muted-foreground", columns)}>
              <span>{t("medicine_list.medicine")}</span><span>{t("medicine_list.intakes")}</span><span>{t("medicine_list.stock")}</span><span>{t("medicine_list.enough_until")}</span>
            </div>
            <ul className="divide-y">
              {medicines.data.map((medicine) => <Row key={medicine.id} calendarId={calendarId} medicine={medicine} until={coverage?.(medicine) ?? null} filled={byPillbox && !!history.data?.length} onOpen={canEdit ? () => setOpen(medicine) : undefined} />)}
            </ul>
          </div>
        )}
      {canEdit && <DeletedMedicines calendarId={calendarId} />}
      {open && <MedicineDialog calendarId={calendarId} scan={open === "scan"} medicine={typeof open === "string" ? null : open} onClose={() => setOpen(null)} />}
    </>
  );
}

function Row({ calendarId, medicine, until, filled, onOpen }: { calendarId: string; medicine: Medicine; until: string | null; /** A pillbox was filled: what is missing are boxes left empty. */ filled: boolean; onOpen?: () => void }) {
  const { t } = useTranslation();
  const format = useFormat();
  const { refill, busy } = useRefill(calendarId);
  const tracked = medicine.boxCapacity > 0;
  const low = tracked && medicine.stock <= medicine.stockAlertThreshold && until !== null;
  return (
    <li className={cn("relative flex flex-col gap-3 px-5 py-4", columns, onOpen && "hover:bg-accent/50")}>
      <div className="min-w-0 pr-8 lg:pr-0">
        {onOpen
          // The whole line opens the medicine; the button inside it stays above.
          ? <button type="button" onClick={onOpen} className="text-left font-bold break-words outline-none after:absolute after:inset-0 focus-visible:after:ring-[3px] focus-visible:after:ring-ring/50 focus-visible:after:ring-inset">{medicine.name}</button>
          : <p className="font-bold break-words">{medicine.name}</p>}
        <p className="text-sm text-muted-foreground">{format.dose(medicine.doseMg)}</p>
      </div>
      <IntakeSummary schedules={medicine.schedules} form={medicine.form} />
      <div>
        <p className={cn("mb-1 text-sm", low ? "font-semibold text-warning-foreground" : "text-muted-foreground")}>
          {!tracked ? t("medicine_list.untracked")
            : medicine.stock < 0 ? t("medicine_list.missing", { quantity: format.quantity(-medicine.stock, medicine.form) })
            : format.quantity(medicine.stock, medicine.form)}
        </p>
        {tracked && (
          <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-muted">
            <div className={cn("h-full rounded-full", low ? "bg-amber-600" : "bg-green-600")} style={{ width: `${Math.min(100, Math.max(0, (medicine.stock / medicine.boxCapacity) * 100))}%` }} />
          </div>
        )}
      </div>
      <p className={cn("text-sm font-bold empty:hidden lg:empty:block", low && "text-warning-foreground")}>
        {until && <><span className="font-normal text-muted-foreground lg:sr-only">{t("medicine_list.enough_until")} </span>{until < today() ? format.shortage(medicine.stock, medicine.form) : format.day(until)}</>}
      </p>
      <div className="flex items-center justify-end gap-3">
        {low && onOpen && (filled && medicine.stock < 0
          ? <Button variant="secondary" className="relative z-10 h-auto min-h-9 flex-1 whitespace-normal lg:flex-none" asChild><Link to={`../pillbox?medicine=${medicine.id}`} relative="path">{t("pillbox.complete")}</Link></Button>
          : <Button variant="secondary" className="relative z-10 flex-1 lg:flex-none" disabled={busy} onClick={() => refill(medicine)}>{t("medicine_list.refill")}</Button>)}
        {onOpen && <ChevronRight className="absolute top-5 right-4 size-4.5 text-muted-foreground lg:static" aria-hidden />}
      </div>
    </li>
  );
}

function DeletedMedicines({ calendarId }: { calendarId: string }) {
  const { t } = useTranslation();
  const { data = [] } = useQuery(queries.medicines(calendarId, { trash: true }));
  const restore = useAction(mutations.restoreMedicine(calendarId));
  return <Trash title={t("medicine_list.deleted")} items={data} busy={restore.isPending} onRestore={(id) => restore.mutate(id)} />;
}
