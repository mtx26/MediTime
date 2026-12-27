import { CircleAlert, Globe, RotateCcw, type LucideIcon } from "lucide-react";
import { QueryClientProvider } from "@tanstack/react-query";
import { createContext, type ReactNode, useContext, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router-dom";
import { errorStatus } from "@meditime/client";
import { Button } from "@/components/ui/button";
import { sampleClient } from "@meditime/client/samples";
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

type Bar = { left: number; top: number; width: number; height: number };

/** Where the text of a masked page is, a bar for each run of words on a line. `origin` is the corner the bars are placed from. */
function textBars(page: HTMLElement, origin: DOMRect): Bar[] {
  const bars: Bar[] = [];
  const texts = document.createTreeWalker(page, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  while (texts.nextNode()) {
    const parent = texts.currentNode.parentElement;
    // Text for screen readers has no place on screen, and a control is already one block.
    if (!parent || !texts.currentNode.nodeValue?.trim() || parent.closest(".sr-only, svg") || getComputedStyle(parent).getPropertyValue("--skeleton-filled")) continue;
    const frame = parent.closest(".truncate, .overflow-hidden")?.getBoundingClientRect();
    range.selectNodeContents(texts.currentNode);
    for (const { left, right, top, height } of range.getClientRects()) {
      const [from, to] = [Math.max(left, frame?.left ?? left), Math.min(right, frame?.right ?? right)];
      if (to - from < 2 || height < 2) continue;
      // The box of a line of text is taller than its letters.
      const bar = { left: Math.round(from - origin.left), top: Math.round(top - origin.top + height * 0.2), width: Math.round(to - from), height: Math.round(height * 0.6) };
      const last = bars.at(-1);
      // Words in bold, a number after its label: one run of text, one bar.
      if (last && Math.abs(last.top + last.height / 2 - bar.top - bar.height / 2) < bar.height / 2 && bar.left - last.left - last.width < 10 && bar.left >= last.left) {
        const [top, bottom] = [Math.min(last.top, bar.top), Math.max(last.top + last.height, bar.top + bar.height)];
        Object.assign(last, { top, height: bottom - top, width: Math.max(last.width, bar.left + bar.width - last.left) });
      } else bars.push(bar);
    }
  }
  return bars;
}

const Masked = createContext(false);
/** Whether this is drawn as a skeleton, with sample data: nothing may then open, move or leave by itself. */
export const useSkeleton = () => useContext(Masked);

/**
 * What is on the way from the server, drawn at once: the page itself, filled with samples and masked.
 * Text becomes grey bars and controls grey blocks, where the real ones will be, so that nothing jumps when they arrive.
 * A page puts itself in it while it waits; with `when`, only a part of it does and the rest stays usable.
 */
export function Skeleton({ when = true, children }: { when?: boolean; children: ReactNode }) {
  const { t } = useTranslation();
  // A sample is missing: the page inside waits again. Nothing rather than a skeleton in a skeleton, without end.
  const nested = useSkeleton();
  const shown = when && !nested;
  const page = useRef<HTMLDivElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const [bars, setBars] = useState<Bar[]>([]);
  // Before the first paint: the bars are there with the page.
  useLayoutEffect(() => {
    if (!shown) return;
    const measure = () => {
      const next = textBars(page.current!, layer.current!.getBoundingClientRect());
      setBars((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next));
    };
    measure();
    // Lines break elsewhere in a window of another width, or once the font is there.
    const resized = new ResizeObserver(measure);
    for (const block of page.current!.children) resized.observe(block);
    document.fonts.addEventListener("loadingdone", measure);
    return () => { resized.disconnect(); document.fonts.removeEventListener("loadingdone", measure); };
  }, [shown]);
  if (!when) return children;
  if (!shown) return null;
  return (
    <div role="status" aria-label={t("loading")} className="contents">
      <div ref={page} className="skeleton" aria-hidden inert>
        <Masked value><QueryClientProvider client={sampleClient}>{children}</QueryClientProvider></Masked>
      </div>
      <div ref={layer} className="skeleton-bars" aria-hidden>{bars.map((bar, index) => <span key={index} style={bar} />)}</div>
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
