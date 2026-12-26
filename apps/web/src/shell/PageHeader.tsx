import { ChevronLeft } from "lucide-react";
import type { MouseEvent, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";

export function Logo({ className }: { className?: string }) {
  const { t } = useTranslation();
  return (
    <span className={cn("flex items-center gap-2 text-xl font-extrabold tracking-tight text-primary dark:text-secondary-foreground", className)}>
      <img src="/icons/icon-192.png" alt="" width={28} height={28} className="size-7" />{t("app.name")}
    </span>
  );
}

/** Title of a page, with the way back and its actions. `text` goes under the title; `menu` stays beside the title on a phone, where the buttons go below. */
export function PageHeader({ title, text, back, menu, children }: { title: string; text?: ReactNode; back?: { to: string; label: string; onClick?: (event: MouseEvent) => void }; menu?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end gap-3">
      <div className="min-w-0 flex-1 basis-52">
        {back && <Link to={back.to} onClick={back.onClick} className="inline-flex items-center gap-1 rounded text-sm font-semibold text-muted-foreground hover:text-foreground"><ChevronLeft className="size-4" aria-hidden />{back.label}</Link>}
        <h1 className="mt-0.5 text-[1.75rem] leading-tight font-extrabold tracking-tight break-words">{title}</h1>
        {text && <p className="mt-1 text-muted-foreground">{text}</p>}
      </div>
      {children && <div className="order-1 flex w-full flex-wrap gap-2 sm:order-none sm:w-auto">{children}</div>}
      {menu}
    </div>
  );
}
