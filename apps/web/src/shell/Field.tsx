import { type ComponentProps, useId } from "react";
import { Input } from "@/components/ui/input";

/** A labelled input, with its error announced to screen readers. */
export function Field({ label, error, ...input }: { label: string; error?: string | null } & ComponentProps<"input">) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold">{label}</label>
      <Input id={id} aria-invalid={!!error} aria-describedby={error ? `${id}-error` : undefined} {...input} />
      {error && <p id={`${id}-error`} role="alert" className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
