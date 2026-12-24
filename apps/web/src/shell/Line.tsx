import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

const tones = {
  info: "bg-secondary text-secondary-foreground",
  good: "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300",
  warning: "bg-warning text-warning-foreground",
};

/** A line of a list: an icon, what it is, what can be done with it. The actions go below on a phone when `wrap` is set. */
export function Line({ icon: Icon, tone = "info", title, text, wrap = false, children }: {
  icon: LucideIcon; tone?: keyof typeof tones; title: ReactNode; text?: ReactNode; wrap?: boolean; children?: ReactNode;
}) {
  return (
    <li className={cn("flex items-center gap-x-3.5 gap-y-2 py-3.5", wrap && "flex-wrap")}>
      <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", tones[tone])}><Icon className="size-5" aria-hidden /></span>
      <div className={cn("min-w-0 flex-1", wrap && "basis-48")}><p className="font-bold break-words">{title}</p>{text && <p className="text-sm break-words text-muted-foreground">{text}</p>}</div>
      {children && <div className={cn("flex shrink-0 items-center gap-2", wrap && "flex-wrap max-sm:w-full max-sm:pl-13.5")}>{children}</div>}
    </li>
  );
}
