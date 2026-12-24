import { addDays, today } from "@meditime/client";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { mutations, queries, useAction } from "@/lib/client";
import { useFormat } from "@/lib/format";
import { DayField } from "@/shell/DayPicker";
import { PageHeader } from "@/shell/Shell";
import { Failure, Loading } from "@/shell/states";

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
  if (!medicines.data) return <Loading />;

  const tracked = medicines.data.filter((m) => m.boxCapacity > 0 && m.schedules.length > 0);
  const back = preview.isPlaceholderData ? undefined : preview.data;
  const number = (value: number) => value < 0 ? `−${format.tablets(-value)}` : value ? format.tablets(value) : "0";
  // The two dates stay in order, and within what can be asked.
  const changeFrom = (day: string) => { setFrom(day); setTo(to < day ? day : to > addDays(day, longest) ? addDays(day, longest) : to); };
  const changeTo = (day: string) => { setTo(day); setFrom(from > day ? day : from < addDays(day, -longest) ? addDays(day, -longest) : from); };
  const submit = () => medicineId && record.mutate({ medicineId, from, to }, {
    onSuccess: ({ tablets }) => {
      toast.success(t("missed.done", { count: Math.ceil(tablets), tablets: format.tablets(tablets) }));
      void navigate(`/${lng}/calendar/${calendarId}`);
    },
  });
  return (
    <>
      <PageHeader title={t("missed.several")} back={{ to: `/${lng}/calendar/${calendarId}/missed-intakes`, label: t("missed.title") }} />
      <div className="grid items-start gap-5 lg:grid-cols-[1.3fr_1fr]">
        <fieldset className="rounded-xl border bg-card p-5 shadow-xs">
          <legend className="float-left text-lg font-bold">{t("missed.which")}</legend>
          <p className="clear-both text-sm text-muted-foreground">{t("missed.why")}</p>
          {tracked.length === 0 && <p className="pt-3">{t("shopping.empty_text")}</p>}
          <div className="mt-2 divide-y">
            {tracked.map((medicine) => (
              <label key={medicine.id} className="flex cursor-pointer items-center gap-3 py-3">
                <input type="radio" name="medicine" className="size-5 shrink-0 accent-primary" checked={medicine.id === medicineId} onChange={() => setMedicineId(medicine.id)} />
                <span className="min-w-0"><strong className="block break-words">{medicine.name}</strong><span className="text-sm text-muted-foreground">{format.dose(medicine.doseMg)}</span></span>
              </label>
            ))}
          </div>
        </fieldset>
        <section className="flex flex-col gap-4 rounded-xl border bg-card p-5 shadow-xs">
          <h2 className="text-lg font-bold">{t("intake_add.which_days")}</h2>
          <div className="grid grid-cols-2 gap-3">
            {[{ label: t("missed.from"), value: from, change: changeFrom }, { label: t("missed.to"), value: to, change: changeTo }].map(({ label, value, change }) => (
              <div key={label} className="flex flex-col gap-1.5"><span aria-hidden className="text-sm font-semibold">{label}</span><DayField label={label} value={value} max={now} onChange={change} /></div>
            ))}
          </div>
          <div aria-live="polite" className="empty:hidden">
            {back && (back.tablets > 0
              ? <p className="rounded-lg bg-green-100 px-4 py-3.5 leading-relaxed text-green-900 dark:bg-green-950 dark:text-green-200">{t("missed.intakes", { count: back.intakes.length })}<br /><strong>{t("missed.stock_goes", { before: number(back.stock), after: number(Math.round((back.stock + back.tablets) * 100) / 100) })}</strong></p>
              : <p className="rounded-lg bg-secondary px-4 py-3.5">{t("missed.nothing_back")}</p>)}
          </div>
          <Button size="lg" className="h-auto min-h-12 whitespace-normal" disabled={!back?.tablets || record.isPending} onClick={submit}>
            {back?.tablets ? t("missed.submit", { count: Math.ceil(back.tablets), tablets: format.tablets(back.tablets) }) : t("missed.submit_empty")}
          </Button>
        </section>
      </div>
    </>
  );
}
