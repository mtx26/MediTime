import type { ReactNode } from "react";

/** A titled block of a page. `side` goes beside the title. */
export function Panel({ title, text, side, children }: { title: string; text?: ReactNode; side?: ReactNode; children?: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 rounded-xl border bg-card p-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0"><h2 className="text-lg font-bold break-words">{title}</h2>{text && <p className="text-sm text-pretty text-muted-foreground">{text}</p>}</div>
        {side}
      </div>
      {children}
    </section>
  );
}
