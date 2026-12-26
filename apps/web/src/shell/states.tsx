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

/** What a page looks like once loaded: cards side by side, the grid of a week, a table of rows, or panels of settings. */
type Shape = "cards" | "week" | "rows" | "panels";

/** The shape of the page at an address, for whoever must draw it before the page itself is there; null for a page that waits for nothing. */
export function shapeOf(pathname: string): Shape | null {
  const [, , first, , second] = pathname.split("/");
  if (first === "calendars") return "cards";
  if (first === "settings" || (first === "calendar" && second === "settings")) return "panels";
  if (first === "calendar") return !second || second === "pillbox" ? "week" : "rows";
  return first === "notifications" ? "rows" : null;
}

/**
 * Shapes of the page to come, where its title and its content will be: nothing jumps when they arrive.
 * `bare` leaves the title out, for a part of a page whose title is already there.
 */
export function Loading({ shape = "cards", bare }: { shape?: Shape; bare?: boolean }) {
  const { t } = useTranslation();
  const line = "rounded-md bg-muted-foreground/15";
  const several = (count: number, item: (index: number) => ReactNode) => Array.from({ length: count }, (_, index) => item(index));
  return (
    <div role="status" aria-label={t("loading")} className="mx-auto flex w-full max-w-7xl animate-pulse flex-col gap-5">
      {!bare && (
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex flex-1 flex-col gap-2.5"><div className={cn(line, "h-4 w-24")} /><div className={cn(line, "h-8 w-60 max-w-full")} /></div>
          {shape !== "panels" && <div className="flex gap-2">{several(shape === "cards" ? 1 : 3, (index) => <div key={index} className={cn(line, "h-10 w-32 rounded-lg max-sm:w-10")} />)}</div>}
        </div>
      )}
      {shape === "cards" && (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {several(3, (index) => (
            <div key={index} className="flex min-h-36 flex-col gap-3.5 rounded-xl border bg-card p-5">
              <div className={cn(line, "h-5 w-1/2")} /><div className={cn(line, "h-4 w-5/6")} /><div className={cn(line, "mt-auto h-10 w-full rounded-lg")} />
            </div>
          ))}
        </div>
      )}
      {shape === "week" && (
        <div className="flex flex-col gap-4 rounded-xl border bg-card p-5">
          <div className="flex items-center gap-2"><div className={cn(line, "h-10 w-64 max-w-[60%] rounded-lg")} /><div className={cn(line, "ml-auto h-10 w-40 max-w-[30%] rounded-lg")} /></div>
          <div className="grid grid-cols-7 gap-2">{several(7, (index) => <div key={index} className={cn(line, "mx-auto h-10 w-10 rounded-lg")} />)}</div>
          {several(3, (row) => <div key={row} className="grid grid-cols-7 gap-2 max-lg:hidden">{several(7, (index) => <div key={index} className={cn(line, "h-16 rounded-xl")} />)}</div>)}
          <div className="flex flex-col gap-3 lg:hidden">{several(3, (index) => <div key={index} className={cn(line, "h-16 rounded-xl")} />)}</div>
        </div>
      )}
      {shape === "rows" && (
        <div className="divide-y overflow-hidden rounded-xl border bg-card">
          {several(5, (index) => (
            <div key={index} className="flex items-center gap-4 px-5 py-4">
              <div className="flex flex-1 flex-col gap-2"><div className={cn(line, "h-5 w-40 max-w-[70%]")} /><div className={cn(line, "h-4 w-24")} /></div>
              <div className={cn(line, "h-4 w-1/4 max-sm:hidden")} /><div className={cn(line, "h-4 w-1/6 max-sm:hidden")} />
            </div>
          ))}
        </div>
      )}
      {shape === "panels" && several(3, (index) => (
        <div key={index} className="grid gap-5 rounded-xl border bg-card p-5 lg:grid-cols-[1fr_2fr]">
          <div className="flex flex-col gap-2.5"><div className={cn(line, "h-5 w-40")} /><div className={cn(line, "h-4 w-56 max-w-full")} /></div>
          <div className="flex flex-col gap-3"><div className={cn(line, "h-11 w-full rounded-lg")} /><div className={cn(line, "h-11 w-2/3 rounded-lg")} /></div>
        </div>
      ))}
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
