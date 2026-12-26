import { CircleAlert, Globe, RotateCcw, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router-dom";
import { errorStatus } from "@meditime/client";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type NoticeProps = { icon: LucideIcon; tone?: "info" | "warning"; title: string; children?: ReactNode; actions?: ReactNode };

/** A whole page that says one thing: nothing yet, no connection, unknown address. */
export function Notice({ icon: Icon, tone = "info", title, children, actions }: NoticeProps) {
  return (
    <section className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center gap-3 px-4 text-center">
      <span className={cn("mb-1 flex size-18 items-center justify-center rounded-2xl", tone === "info" ? "bg-secondary text-primary" : "bg-warning text-warning-foreground")}>
        <Icon className="size-8" aria-hidden />
      </span>
      <h1 className="text-2xl font-extrabold tracking-tight">{title}</h1>
      <div className="leading-relaxed text-pretty text-muted-foreground">{children}</div>
      <div className="mt-2 flex flex-wrap justify-center gap-2">{actions}</div>
    </section>
  );
}

/** Shapes of the page to come, where its title and its cards will be: nothing jumps when they arrive. */
export function Loading({ cards = 3 }: { cards?: number }) {
  const { t } = useTranslation();
  const line = "rounded-md bg-muted-foreground/15";
  return (
    <div role="status" aria-label={t("loading")} className="mx-auto flex w-full max-w-7xl animate-pulse flex-col gap-6">
      <div className="flex flex-col gap-2.5"><div className={cn(line, "h-4 w-24")} /><div className={cn(line, "h-8 w-60 max-w-full")} /></div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: cards }, (_, index) => (
          <div key={index} className="flex flex-col gap-3.5 rounded-2xl border bg-card p-5">
            <div className={cn(line, "h-5 w-1/2")} /><div className={cn(line, "h-4 w-5/6")} /><div className={cn(line, "h-4 w-1/3")} />
          </div>
        ))}
      </div>
    </div>
  );
}

export function NoConnection({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <Notice icon={Globe} tone="warning" title={t("states.offline_title")} actions={<Button onClick={onRetry}><RotateCcw />{t("retry")}</Button>}>
      {t("states.offline_text")}
    </Notice>
  );
}

export function NotFound() {
  const { t } = useTranslation();
  const { lng } = useParams();
  return (
    <Notice icon={CircleAlert} title={t("states.not_found_title")} actions={<Button asChild><Link to={`/${lng}/calendars`}>{t("states.back_to_calendars")}</Link></Button>}>
      {t("states.not_found_text")}
    </Notice>
  );
}

/** What replaces a page whose main request failed: gone (or never shared), or unreachable. */
export function Failure({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const status = errorStatus(error);
  return status !== null && status < 500 ? <NotFound /> : <NoConnection onRetry={onRetry} />;
}
