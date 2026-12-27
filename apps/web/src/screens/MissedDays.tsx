import { addDays, today } from "@meditime/client";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { mutations, queries, useAction } from "@/lib/client";
import { useFormat } from "@/lib/format";
import { preview as sample } from "@meditime/client/samples";
import { Radios } from "@/shell/controls";
import { DayField } from "@/shell/DayPicker";
import { PageHeader } from "@/shell/PageHeader";
import { Failure, Skeleton } from "@/shell/states";

/** The API looks at three months at most. */
const longest = 91;

/** A medicine not taken for several days: pharmacy out of stock, hospital… */
export default function MissedDays() {
  const { calendarId = "", lng } = useParams();
  const { t } = useTranslation();
  const format = useFormat();
  const navigate = useNavigate();
  const now = today();
  const [medicineId, setMedicineId] = useState<string | null>(null);
  const [from, setFrom] = useState(addDays(now, -1));
  const [to, setTo] = useState(addDays(now, -1));
  const medicines = useQuery(queries.medicines(calendarId));
  const preview = useQuery({ ...queries.missedIntakesPreview(calendarId, { medicineId: medicineId ?? "", from, to }), enabled: !!medicineId, placeholderData: keepPreviousData });
  const record = useAction(mutations.recordMissedIntakes(calendarId));
  if (medicines.isError && !medicines.data) return <Failure error={medicines.error} onRetry={() => void medicines.refetch()} />;
  if (!medicines.data) return <Skeleton><MissedDays /></Skeleton>;

  const tracked = medicines.data.filter((m) => m.boxCapacity > 0 && m.schedules.length > 0);
  const back = preview.isPlaceholderData ? undefined : preview.data;
  const form = medicines.data.find((m) => m.id === medicineId)?.form ?? "tablet";
  const number = (value: number) => value < 0 ? `−${format.amount(-value, form)}` : format.amount(value, form);
  // The two dates stay in order, and within what can be asked.
  const changeFrom = (day: string) => { setFrom(day); setTo(to < day ? day : to > addDays(day, longest) ? addDays(day, longest) : to); };
  const changeTo = (day: string) => { setTo(day); setFrom(from > day ? day : from < addDays(day, -longest) ? addDays(day, -longest) : from); };
  const submit = () => medicineId && record.mutate({ medicineId, from, to }, {
    onSuccess: ({ tablets }) => {
      toast.success(t("missed.done", { quantity: format.quantity(tablets, form) }));
      void navigate(`/${lng}/calendar/${calendarId}`);
    },
  });
  return (
    <>
      <PageHeader title={t("missed.several")} back={{ to: `/${lng}/calendar/${calendarId}/missed-intakes`, label: t("missed.title") }} />
      <div className="grid items-start gap-5 lg:grid-cols-[1.3fr_1fr]">
        <section className="rounded-xl border bg-card p-5 pb-2 shadow-xs">
          <h2 className="text-lg font-bold">{t("missed.which")}</h2>
          <p className="mb-1 text-sm text-muted-foreground">{t("missed.why")}</p>
          {tracked.length === 0 && <p className="pt-3">{t("shopping.empty_text")}</p>}
          <Radios name="medicine" label={t("missed.which")} value={medicineId} onChange={setMedicineId} options={tracked.map((m) => ({ id: m.id, title: m.name, text: format.dose(m.doseMg) }))} />
        </section>
        <section className="flex flex-col gap-4 rounded-xl border bg-card p-5 shadow-xs">
          <h2 className="text-lg font-bold">{t("intake_add.which_days")}</h2>
          <div className="grid grid-cols-2 gap-3">
            {[{ label: t("missed.from"), value: from, change: changeFrom }, { label: t("missed.to"), value: to, change: changeTo }].map(({ label, value, change }) => (
              <div key={label} className="flex flex-col gap-1.5"><span aria-hidden className="text-sm font-semibold">{label}</span><DayField label={label} value={value} max={now} onChange={change} /></div>
            ))}
          </div>
          <div aria-live="polite" className="empty:hidden">
            {medicineId && !back && !preview.isError && <Skeleton><p className="rounded-lg px-4 py-3.5 leading-relaxed">{t("missed.intakes", { count: sample.intakes.length })}<br /><strong>{t("missed.stock_goes", { before: number(sample.stock), after: number(sample.stock + sample.tablets) })}</strong></p></Skeleton>}
            {back && (back.tablets > 0
              ? <p className="rounded-lg bg-green-100 px-4 py-3.5 leading-relaxed text-green-900 dark:bg-green-950 dark:text-green-200">{t("missed.intakes", { count: back.intakes.length })}<br /><strong>{t("missed.stock_goes", { before: number(back.stock), after: number(Math.round((back.stock + back.tablets) * 100) / 100) })}</strong></p>
              : <p className="rounded-lg bg-secondary px-4 py-3.5">{t("missed.nothing_back")}</p>)}
          </div>
          <Button size="lg" className="h-auto min-h-12 whitespace-normal" disabled={!back?.tablets || record.isPending} onClick={submit}>
            {back?.tablets ? t("missed.submit", { quantity: format.quantity(back.tablets, form) }) : t("missed.submit_empty")}
          </Button>
        </section>
      </div>
    </>
  );
}
