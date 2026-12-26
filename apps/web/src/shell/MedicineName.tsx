import { doseIn, type Known, knownOf } from "@meditime/client";
import { useQuery } from "@tanstack/react-query";
import { type ComponentProps, type KeyboardEvent, type ReactNode, useEffect, useId, useRef, useState } from "react";
import { queries } from "@/lib/client";
import { useFormat } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Field } from "./Field";

type FieldProps = Omit<ComponentProps<typeof Field>, "value" | "onChange" | "label">;

/**
 * The name and the dose of a medicine. While either is typed, the reference list offers the medicines
 * that match: picking one fills what it knows, and nothing forces to pick.
 * `children` come between the two fields.
 */
export function MedicineName({ name, dose, labels, onName, onDose, onPick, nameField, doseField, children }: {
  name: string; dose: string; labels: { name: string; dose: string }; onName: (name: string) => void; onDose: (dose: string) => void; onPick: (known: Known) => void;
  nameField?: FieldProps; doseField?: FieldProps; children?: ReactNode;
}) {
  const format = useFormat();
  const id = useId();
  // Offered only once the person types: what is already there is not a question.
  const [asking, setAsking] = useState<false | "name" | "dose">(false);
  const [asked, setAsked] = useState("");
  const [active, setActive] = useState(-1);
  useEffect(() => {
    const timer = setTimeout(() => setAsked(name), 250);
    return () => clearTimeout(timer);
  }, [name]);
  const catalog = useQuery({ ...queries.catalog(asked), enabled: asking && asked.trim().length >= 2 });
  // A dose being typed narrows the list; the one that was there says nothing of the name being typed.
  const typedDose = asking === "dose" ? dose.trim().replace(",", ".") : "";
  const found = asking && name.trim().length >= 2 ? (catalog.data ?? []).filter((item) => !typedDose || doseIn(item.dose).startsWith(typedDose)).slice(0, 8) : [];
  const pick = (item: (typeof found)[number]) => {
    setAsking(false);
    onPick(knownOf(item, name));
  };
  const typing = (field: "name" | "dose", change: (text: string) => void) => (text: string) => { setAsking(field); setActive(-1); change(text); };
  const keys = (e: KeyboardEvent) => {
    if (!found.length) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((active + 1) % found.length); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((Math.max(active, 0) + found.length - 1) % found.length); }
    else if (e.key === "Enter" && found[active]) { e.preventDefault(); pick(found[active]); }
  };
  // The list opens under the field: in a short window (a keyboard on screen), it is brought into view.
  const list = useRef<HTMLUListElement>(null);
  const open = found.length > 0;
  useEffect(() => { if (open) list.current?.scrollIntoView({ block: "nearest" }); }, [open]);
  const combobox = {
    autoComplete: "off", role: "combobox", "aria-expanded": found.length > 0, "aria-controls": id, "aria-autocomplete": "list",
    "aria-activedescendant": active >= 0 && found[active] ? `${id}-${active}` : undefined, onBlur: () => setAsking(false), onKeyDown: keys,
  } as const;
  return (
    <>
      <div className={cn("relative min-w-0", nameField?.className)}>
        <Field {...nameField} {...combobox} className={undefined} label={labels.name} value={name} onChange={(e) => typing("name", onName)(e.target.value)} />
        <ul ref={list} id={id} role="listbox" aria-label={labels.name} className={cn("absolute inset-x-0 top-full z-10 mt-1 max-h-64 scroll-mb-3 overflow-y-auto overscroll-contain rounded-lg border bg-card p-1 shadow-lg [@media(max-height:560px)]:max-h-40", !found.length && "hidden")}>
          {found.map((item, index) => {
            const itemDose = doseIn(item.dose);
            return (
              // The press is caught before the field loses the focus, which would close the list.
              <li key={item.id} id={`${id}-${index}`} role="option" aria-selected={index === active} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(item)} onMouseEnter={() => setActive(index)} className={cn("cursor-pointer rounded-md px-3 py-2", index === active && "bg-accent")}>
                <span className="block font-semibold break-words">{item.name}</span>
                <span className="block text-sm text-muted-foreground">{[itemDose ? format.dose(Number(itemDose)) : item.dose, item.packaging].filter(Boolean).join(" · ")}</span>
              </li>
            );
          })}
        </ul>
      </div>
      {children}
      <Field {...doseField} {...combobox} label={labels.dose} value={dose} onChange={(e) => typing("dose", onDose)(e.target.value)} />
    </>
  );
}
