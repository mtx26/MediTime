import type { LucideIcon } from "lucide-react-native";
import { useState } from "react";
import { Mark } from "./controls";
import { Group, Row, Value } from "./Group";
import { Sheet } from "./Sheet";

/** One choice among more than fit side by side: a row that says the current one and opens the list. */
export function Choice<T extends string>({ label, options, value, onChange }: {
  label: string; options: { id: T; label: string; icon?: LucideIcon; color?: string }[]; value: T; onChange: (id: T) => void;
}) {
  const [open, setOpen] = useState(false);
  const current = options.find(({ id }) => id === value)?.label ?? "";
  return (
    <>
      <Row title={label} height={54} label={`${label} : ${current}`} right={<Value>{current}</Value>} onPress={() => setOpen(true)} />
      <Sheet title={label} visible={open} onClose={() => setOpen(false)}>
        <Group>
          {options.map(({ id, label: text, icon: Icon, color }) => (
            <Row key={id} title={text} height={52} selected={id === value} left={Icon && <Icon size={20} color={color} strokeWidth={2.2} />} right={<Mark on={id === value} />} onPress={() => { onChange(id); setOpen(false); }} />
          ))}
        </Group>
      </Sheet>
    </>
  );
}
