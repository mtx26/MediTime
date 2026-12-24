import type { Schedule } from "@meditime/client";
import { useTranslation } from "react-i18next";
import { useFormat } from "@/lib/format";
import { cn } from "@/lib/utils";
import { type Moment, moments } from "@/shell/moments";

/** `Matin : 1`, `Soir : 1 puis ½, en alternance`: one line for each moment, or for those taken alike. */
export function IntakeSummary({ schedules, className }: { schedules: (Schedule & { timeOfDay: Moment })[]; className?: string }) {
  const { t, i18n } = useTranslation();
  const format = useFormat();
  const lines = new Map<string, string[]>();
  for (const { id } of moments) {
    const own = schedules.filter((s) => s.timeOfDay === id);
    if (own.length === 0) continue;
    const text = format.intakes(own);
    lines.set(text, [...(lines.get(text) ?? []), t(id)]);
  }
  if (lines.size === 0) return <p className={cn("text-sm text-muted-foreground", className)}>{t("intakes.none")}</p>;
  // German writes nouns with a capital anywhere in the sentence.
  const names = (items: string[]) => format.list(items.map((item, i) => (i > 0 && i18n.language !== "de" ? item.toLocaleLowerCase(i18n.language) : item)));
  return (
    <ul className={cn("flex flex-col gap-0.5 text-sm", className)}>
      {[...lines].map(([text, items]) => <li key={text}><strong>{names(items)}</strong>{t("intake_editor.colon")}{text}</li>)}
    </ul>
  );
}
