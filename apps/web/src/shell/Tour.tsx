import { Popover as PopoverPrimitive } from "radix-ui";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";

/** What is shown, in order: the first on the list of calendars, the others in a calendar. Each names a `data-tour`. */
const steps = ["card", "boxes", "pillbox", "share", "more"] as const;
const key = "tour";
const saved = () => (localStorage.getItem(key) === "done" ? steps.length : Math.min(steps.length, Number(localStorage.getItem(key)) || 0));
const save = (step: number) => localStorage.setItem(key, step >= steps.length ? "done" : String(step));

export const restartTour = () => save(0);

/**
 * A short visit, once on each device. It goes on where it was left when the person follows
 * a button instead of reading. `next` is where the visit continues after the first step.
 */
export function Tour({ page, next }: { page: "list" | "calendar"; next?: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  // Someone who opened a card by themselves has understood it.
  const [step, setStep] = useState(() => (page === "calendar" ? Math.max(1, saved()) : saved()));
  const [target, setTarget] = useState<{ step: number; current: HTMLElement } | null>(null);
  const here = step < steps.length && (step === 0) === (page === "list");
  useEffect(() => {
    if (!here) return;
    const current = document.querySelector<HTMLElement>(`[data-tour="${steps[step]}"]`);
    setTarget(current && { step, current });
  }, [here, step]);
  if (!here || target?.step !== step) return null;
  const go = (to: number) => {
    save(to);
    setStep(to);
    if (to === 1 && next) void navigate(next);
  };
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
        <h2 id="tour-title" className="mt-0.5 text-lg leading-snug font-bold">{t(`visit.${steps[step]}`)}</h2>
        <p id="tour-text" className="mt-1">{t(`visit.${steps[step]}_text`)}</p>
        <div className="mt-4 flex items-center justify-between gap-2">
          {last ? <span /> : <Button variant="ghost" className="-ml-3 text-white hover:bg-white/15 hover:text-white dark:hover:bg-white/15" onClick={() => go(steps.length)}>{t("visit.skip")}</Button>}
          <Button className="bg-white text-blue-700 hover:bg-white/90" onClick={() => go(step + 1)}>{t(last ? "visit.done" : "visit.next")}</Button>
        </div>
        <PopoverPrimitive.Arrow width={18} height={9} className="fill-blue-600" />
      </PopoverContent>
    </Popover>
  );
}
