import { type Form, type IntakeSchedule, intakesByMoment } from "@meditime/client";
import { useTranslation } from "react-i18next";
import { useFormat } from "@/lib/format";
import { cn } from "@/lib/utils";

/** `Matin : 1`, `Soir : 1 puis ½, en alternance`: one line for each moment, or for those taken alike. */
export function IntakeSummary({ schedules, form, className }: { schedules: IntakeSchedule[]; /** Tablets when it is not told. */ form?: Form; className?: string }) {
  const { t } = useTranslation();
  const format = useFormat();
  const lines = intakesByMoment(schedules, format, form);
  if (lines.length === 0) return <p className={cn("text-sm text-muted-foreground", className)}>{t("intakes.none")}</p>;
  return (
    <ul className={cn("flex flex-col gap-0.5 text-sm", className)}>
      {lines.map(({ text, times }) => <li key={text}><strong>{format.moments(times)}</strong>{t("intake_editor.colon")}{text}</li>)}
    </ul>
  );
}
