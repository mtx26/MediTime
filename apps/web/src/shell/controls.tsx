import { Minus, Plus } from "lucide-react";
import { stepFrom } from "@meditime/client";
import { type ReactNode, useState } from "react";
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

/**
 * A number changed by touch, without a keyboard. `label` names it for screen readers.
 * With `parse`, the number can also be typed, for what the buttons do not reach: a third of a tablet.
 */
export function Stepper({ label, value, text, step = 1, min, max, parse, onChange }: {
  label: string; value: number; text: string; step?: number; min: number; max: number; parse?: (text: string) => number | null; onChange: (value: number) => void;
}) {
  const { t } = useTranslation();
  // Null while the number is only shown; what is typed is read when the field is left.
  const [typing, setTyping] = useState<string | null>(null);
  const commit = () => {
    const read = typing ? parse!(typing) : null;
    if (read !== null && read <= max) onChange(read);
    setTyping(null);
  };
  return (
    <div role="group" aria-label={label} className="flex items-center">
      <Button type="button" variant="outline" size="icon" aria-label={t("intake_add.less")} disabled={value <= min} onClick={() => onChange(stepFrom(value, step, false, min, max))}><Minus /></Button>
      {parse
        ? <input
            aria-label={label} inputMode="text" autoComplete="off" value={typing ?? ""} placeholder={text}
            onFocus={() => setTyping("")} onChange={(e) => setTyping(e.target.value)} onBlur={commit}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); } }}
            className="mx-1 h-10 w-16 min-w-0 rounded-lg border border-transparent bg-transparent text-center text-lg font-bold outline-none placeholder:text-foreground placeholder:opacity-100 hover:border-input focus:placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
          />
        : <strong className="min-w-12 text-center text-lg" aria-live="polite">{text}</strong>}
      <Button type="button" variant="outline" size="icon" aria-label={t("intake_add.more")} disabled={value >= max} onClick={() => onChange(stepFrom(value, step, true, min, max))}><Plus /></Button>
    </div>
  );
}

/** One choice among a few that need a word of explanation. */
export function Radios<T extends string>({ name, label, options, value, onChange }: {
  name: string; label: ReactNode; options: { id: T; title: ReactNode; text?: ReactNode }[]; value: T | null; onChange: (id: T) => void;
}) {
  return (
    <fieldset>
      <legend className="sr-only">{label}</legend>
      <div className="divide-y">
        {options.map((option) => (
          <label key={option.id} className="flex cursor-pointer items-center gap-3 py-3">
            <input type="radio" name={name} className="size-5 shrink-0 accent-primary" checked={option.id === value} onChange={() => onChange(option.id)} />
            <span className="min-w-0"><strong className="block break-words">{option.title}</strong>{option.text && <span className="text-sm text-muted-foreground">{option.text}</span>}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
