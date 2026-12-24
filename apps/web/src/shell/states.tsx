import { CircleAlert, Globe, RotateCcw, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router-dom";
import { errorStatus } from "@meditime/client";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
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

export function Loading() {
  const { t } = useTranslation();
  return <div role="status" aria-label={t("loading")} className="flex min-h-[60vh] items-center justify-center text-primary"><Spinner className="size-7" /></div>;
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
