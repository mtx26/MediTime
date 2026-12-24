import { today } from "@meditime/client";
import { ChevronRight, Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useFormat } from "@/lib/format";

type Props = { title: string; items: { id: string; name: string; deletedAt: string | null }[]; busy: boolean; onRestore: (id: string) => void };

/** What was deleted and can still be recovered: a line, only when there is something in it. */
export function Trash({ title, items, busy, onRestore }: Props) {
  const { t } = useTranslation();
  const format = useFormat();
  const [open, setOpen] = useState(false);
  if (items.length === 0 && !open) return null;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="flex items-center gap-3 rounded-xl border bg-card px-5 py-3.5 text-left font-semibold shadow-xs hover:border-primary">
        <Trash2 className="size-4.5 text-muted-foreground" aria-hidden />
        <span className="flex-1">{title}</span>
        <span className="font-medium text-muted-foreground">{items.length}</span>
        <ChevronRight className="size-4.5 text-muted-foreground" aria-hidden />
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{t("calendar_list.deleted_text")}</DialogDescription>
          </DialogHeader>
          <ul className="divide-y">
            {items.map((item) => (
              <li key={item.id} className="flex items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{item.name}</p>
                  <p className="text-sm text-muted-foreground">{t("calendar_list.deleted_on", { date: format.day(today(new Date(item.deletedAt!))) })}</p>
                </div>
                <Button variant="secondary" disabled={busy} onClick={() => onRestore(item.id)}>{t("calendar_list.restore")}</Button>
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>
    </>
  );
}
