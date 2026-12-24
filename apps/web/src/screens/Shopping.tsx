import { today } from "@meditime/client";
import { useQuery } from "@tanstack/react-query";
import { Check, Copy, MessageSquare } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useParams } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { queries } from "@/lib/client";
import { useFormat } from "@/lib/format";
import { PageHeader } from "@/shell/Shell";
import { Failure, Loading, Notice } from "@/shell/states";
import { useStock } from "./stock";

/** What to buy again, as a message to send to whoever goes to the pharmacy. */
export default function Shopping() {
  const { calendarId = "", lng } = useParams();
  const { t } = useTranslation();
  const format = useFormat();
  const calendar = useQuery(queries.calendar(calendarId));
  const medicines = useQuery(queries.medicines(calendarId));
  const stock = useStock(calendar.data);
  // Only what the person changed: the low ones are ticked to begin with.
  const [ticked, setTicked] = useState<Record<string, boolean>>({});

  const failed = [calendar, medicines].find((query) => query.isError && !query.data);
  if (failed) return <Failure error={failed.error} onRetry={() => { void calendar.refetch(); void medicines.refetch(); }} />;
  if (!calendar.data || !stock) return <Loading />;

  const full = (medicine: { name: string; doseMg: number | null }) => [medicine.name, format.dose(medicine.doseMg)].filter(Boolean).join(" ");
  const chosen = stock.filter((medicine) => ticked[medicine.id] ?? medicine.low);
  const message = [
    t("shopping.message", { name: calendar.data.name }),
    ...chosen.map((m) => `• ${t(m.stock < 0 ? "shopping.line_missing" : "shopping.line_left", { medicine: full(m), tablets: m.stock === 0 ? 0 : format.tablets(Math.abs(m.stock)) })}`),
  ].join("\n");
  const copy = () => navigator.clipboard.writeText(message).then(() => toast.success(t("shopping.copied")), () => toast.error(t("errors.internal_error")));
  return (
    <>
      <PageHeader title={t("shopping.title")} back={{ to: `/${lng}/calendar/${calendarId}`, label: calendar.data.name }} />
      {stock.length === 0 ? <Notice icon={Check} title={t("shopping.empty_title")}>{t("shopping.empty_text")}</Notice> : (
        <div className="grid items-start gap-5 lg:grid-cols-[1.3fr_1fr]">
          <section className="rounded-xl border bg-card p-5 shadow-xs">
            <h2 className="mb-1 text-lg font-bold">{t("shopping.in_list")}</h2>
            <ul className="divide-y">
              {stock.map((medicine) => (
                <li key={medicine.id}>
                  <label className="flex cursor-pointer items-center gap-3 py-3">
                    <Checkbox className="size-5.5" checked={ticked[medicine.id] ?? medicine.low} onCheckedChange={(on) => setTicked({ ...ticked, [medicine.id]: on === true })} />
                    <span className="min-w-0"><strong className="block break-words">{full(medicine)}</strong><span className="text-sm text-muted-foreground">{medicine.until < today() ? t("medicine_list.empty_stock") : t("shopping.enough_until", { date: format.day(medicine.until) })}</span></span>
                  </label>
                </li>
              ))}
            </ul>
          </section>
          <section className="flex flex-col gap-4 rounded-xl border bg-card p-5 shadow-xs">
            <h2 className="text-lg font-bold">{t("shopping.your_message")}</h2>
            {chosen.length === 0 ? <p className="text-muted-foreground">{t("shopping.nothing_chosen")}</p> : (
              <>
                <p className="rounded-lg bg-slot px-4 py-3.5 leading-relaxed break-words whitespace-pre-line">{message}</p>
                <div className="flex flex-wrap gap-2 *:flex-1">
                  <Button size="lg" asChild><a href={`sms:?&body=${encodeURIComponent(message)}`}><MessageSquare />{t("shopping.sms")}</a></Button>
                  <Button size="lg" variant="outline" onClick={() => void copy()}><Copy />{t("shopping.copy")}</Button>
                </div>
              </>
            )}
          </section>
        </div>
      )}
    </>
  );
}
