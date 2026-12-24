import { Minus, Plus } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** One choice among a few, all visible. */
export function Choice<T extends string>({ label, options, value, onChange, className }: {
  label: string; options: { id: T; label: ReactNode }[]; value: T; onChange: (id: T) => void; className?: string;
}) {
  return (
    <div role="group" aria-label={label} className={cn("flex rounded-lg bg-muted p-1", className)}>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          aria-pressed={option.id === value}
          onClick={() => onChange(option.id)}
          className={cn("min-h-9 flex-1 rounded-md px-2.5 text-sm font-semibold outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50", option.id === value ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground")}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

/** A number changed by touch, without a keyboard. `label` names it for screen readers. */
export function Stepper({ label, value, text, step = 1, min, max, onChange }: {
  label: string; value: number; text: string; step?: number; min: number; max: number; onChange: (value: number) => void;
}) {
  const { t } = useTranslation();
  return (
    <div role="group" aria-label={label} className="flex items-center">
      <Button type="button" variant="outline" size="icon" aria-label={t("intake_add.less")} disabled={value <= min} onClick={() => onChange(Math.max(min, value - step))}><Minus /></Button>
      <strong className="min-w-12 text-center text-lg" aria-live="polite">{text}</strong>
      <Button type="button" variant="outline" size="icon" aria-label={t("intake_add.more")} disabled={value >= max} onClick={() => onChange(Math.min(max, value + step))}><Plus /></Button>
    </div>
  );
}
