import { useMutation, useQuery } from "@tanstack/react-query";
import { Popover as PopoverPrimitive } from "radix-ui";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { mutations, queries } from "@/lib/client";
import { useSkeleton } from "./states";

type Page = "list" | "calendar" | "boxes";
/**
 * What is shown, in order, and on which page: the list of calendars, then a calendar, then its medicines.
 * Each names a `data-tour`; one that is not on the page (a button the person has no right to) is passed over.
 */
const steps: { id: string; page: Page }[] = [
  { id: "new", page: "list" }, { id: "bell", page: "list" }, { id: "account", page: "list" }, { id: "card", page: "list" },
  { id: "week", page: "calendar" }, { id: "boxes", page: "calendar" }, { id: "pillbox", page: "calendar" }, { id: "share", page: "calendar" }, { id: "more", page: "calendar" },
  { id: "add", page: "boxes" }, { id: "scan", page: "boxes" }, { id: "prescription", page: "boxes" },
];
const firstOf = (page: Page) => steps.findIndex((step) => step.page === page);
// Where this device was in the visit. Whether the visit is over is kept with the account.
const key = "tour";
const saved = () => Math.min(steps.length - 1, Number(localStorage.getItem(key)) || 0);
const save = (step: number) => localStorage.setItem(key, String(step));

/** Starts the visit again, on every device of the account. */
export function useRestartTour() {
  const { mutateAsync } = useMutation(mutations.updateSettings());
  return () => { save(0); return mutateAsync({ tourDone: false }); };
}

/**
 * A visit of the application, once for an account. It goes on where it was left when the person follows
 * a button instead of reading. `routes` are the pages the visit continues on.
 */
export function Tour({ page, routes = {} }: { page: Page; routes?: Partial<Record<Page, string>> }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const settings = useQuery(queries.settings());
  const { mutate } = useMutation(mutations.updateSettings());
  // Someone who opened a calendar by themselves has understood its card.
  const [step, setStep] = useState(() => (page === "calendar" ? Math.max(firstOf("calendar"), saved()) : saved()));
  const [target, setTarget] = useState<{ step: number; current: HTMLElement } | null>(null);
  // A page still drawn as a skeleton has nothing to point at.
  const here = !useSkeleton() && settings.data?.tourDone === false && step < steps.length && steps[step].page === page;
  const go = (to: number) => {
    if (to >= steps.length) { save(0); mutate({ tourDone: true }); } else save(to);
    setStep(to);
    const next = steps[to]?.page;
    if (next && next !== page && routes[next]) void navigate(routes[next]);
  };
  useEffect(() => {
    if (!here) return;
    const find = () => document.querySelector<HTMLElement>(`[data-tour="${steps[step].id}"]:not(.skeleton *)`);
    const show = (current: HTMLElement) => { current.scrollIntoView({ block: "nearest" }); setTarget({ step, current }); };
    const current = find();
    if (current) return show(current);
    // The page may still be drawing; what is not there after that is not for this person.
    const timer = setTimeout(() => { const late = find(); if (late) show(late); else go(step + 1); }, 700);
    return () => clearTimeout(timer);
  }, [here, step]); // eslint-disable-line react-hooks/exhaustive-deps -- `go` only reads what this effect depends on
  if (!here || target?.step !== step) return null;
  const last = step === steps.length - 1;
  return (
    <Popover key={step} open onOpenChange={() => go(steps.length)}>
      <PopoverAnchor virtualRef={target} />
      <PopoverContent
        aria-labelledby="tour-title" aria-describedby="tour-text" sideOffset={6} collisionPadding={16}
        onInteractOutside={(event) => event.preventDefault()}
        className="w-80 max-w-[calc(100vw-2rem)] rounded-xl border-0 bg-blue-600 p-4 text-white shadow-xl"
      >
        <p className="text-sm text-white/85">{t("visit.step", { step: step + 1, count: steps.length })}</p>
        <h2 id="tour-title" className="mt-0.5 text-lg leading-snug font-bold">{t(`visit.${steps[step].id}`)}</h2>
        <p id="tour-text" className="mt-1">{t(`visit.${steps[step].id}_text`)}</p>
        <div className="mt-4 flex items-center justify-between gap-2">
          {last ? <span /> : <Button variant="ghost" className="-ml-3 text-white hover:bg-white/15 hover:text-white dark:hover:bg-white/15" onClick={() => go(steps.length)}>{t("visit.skip")}</Button>}
          <Button className="bg-white text-blue-700 hover:bg-white/90" onClick={() => go(step + 1)}>{t(last ? "visit.done" : "visit.next")}</Button>
        </div>
        <PopoverPrimitive.Arrow width={18} height={9} className="fill-blue-600" />
      </PopoverContent>
    </Popover>
  );
}
