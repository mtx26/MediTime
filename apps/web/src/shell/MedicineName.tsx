import { doseIn, formIn, type Form } from "@meditime/client";
import { useQuery } from "@tanstack/react-query";
import { type ComponentProps, useEffect, useId, useState } from "react";
import { queries } from "@/lib/client";
import { useFormat } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Field } from "./Field";

/** What the reference list knows of a medicine picked by its name. */
export type Known = { name: string; dose: string; fmdCode: string | null; form?: Form };

/**
 * The name of a medicine. While it is typed, the reference list offers the medicines that match:
 * picking one fills what it knows, and nothing forces to pick.
 */
export function MedicineName({ value, onChange, onPick, ...field }: { value: string; onChange: (name: string) => void; onPick: (known: Known) => void } & Omit<ComponentProps<typeof Field>, "value" | "onChange">) {
  const format = useFormat();
  const id = useId();
  // Offered only once the person types: a name already there is not a question.
  const [asking, setAsking] = useState(false);
  const [asked, setAsked] = useState("");
  const [active, setActive] = useState(-1);
  useEffect(() => {
    const timer = setTimeout(() => setAsked(value), 250);
    return () => clearTimeout(timer);
  }, [value]);
  const catalog = useQuery({ ...queries.catalog(asked), enabled: asking && asked.trim().length >= 2 });
  const found = asking && value.trim().length >= 2 ? (catalog.data ?? []).slice(0, 8) : [];
  const pick = (item: (typeof found)[number]) => {
    setAsking(false);
    onPick({ name: item.name ?? value, dose: doseIn(item.dose), fmdCode: item.fmdCode, form: formIn(item.pharmaceuticalForm) });
  };
  return (
    <div className={cn("relative min-w-0", field.className)}>
      <Field
        {...field} className={undefined} value={value} autoComplete="off"
        role="combobox" aria-expanded={found.length > 0} aria-controls={id} aria-autocomplete="list" aria-activedescendant={active >= 0 && found[active] ? `${id}-${active}` : undefined}
        onChange={(e) => { setAsking(true); setActive(-1); onChange(e.target.value); }}
        onBlur={() => setAsking(false)}
        onKeyDown={(e) => {
          if (!found.length) return;
          if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setActive((active + (e.key === "ArrowDown" ? 1 : found.length - 1) + (active < 0 && e.key === "ArrowUp" ? 1 : 0)) % found.length); }
          else if (e.key === "Enter" && found[active]) { e.preventDefault(); pick(found[active]); }
        }}
      />
      <ul id={id} role="listbox" aria-label={field.label} className={cn("absolute inset-x-0 top-full z-10 mt-1 max-h-64 overflow-y-auto overscroll-contain rounded-lg border bg-card p-1 shadow-lg", !found.length && "hidden")}>
        {found.map((item, index) => {
          const dose = doseIn(item.dose);
          return (
            // The press is caught before the field loses the focus, which would close the list.
            <li key={item.id} id={`${id}-${index}`} role="option" aria-selected={index === active} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(item)} onMouseEnter={() => setActive(index)} className={cn("cursor-pointer rounded-md px-3 py-2", index === active && "bg-accent")}>
              <span className="block font-semibold break-words">{item.name}</span>
              <span className="block text-sm text-muted-foreground">{[dose ? format.dose(Number(dose)) : item.dose, item.packaging].filter(Boolean).join(" · ")}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
