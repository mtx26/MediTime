import { type ComponentProps, useId } from "react";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";

/** A labelled input, with its error announced to screen readers. */
export function Field({ label, error, suffix, className, ...input }: { label: string; error?: string | null; suffix?: string } & ComponentProps<"input">) {
  const id = useId();
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <label htmlFor={id} className="text-sm font-semibold">{label}</label>
      <div className="relative">
        <Input
          id={id} aria-invalid={!!error} aria-describedby={error ? `${id}-error` : undefined}
          // A unit written in full (`millilitres`) needs more room than `mg`.
          className={cn(suffix && (suffix.length > 3 ? "pr-28" : "pr-12"))}
          {...input}
        />
        {suffix && <span aria-hidden className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground">{suffix}</span>}
      </div>
      {error && <p id={`${id}-error`} role="alert" className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
