import { today, weekDays, dayIn } from "@meditime/client";
import { errorStatus } from "@meditime/client";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Lock, Pill, TriangleAlert } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link, Outlet, useParams, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { auth, queries } from "@/lib/client";
import { Logo, PageHeader } from "@/shell/PageHeader";
import { Failure, Notice, Skeleton } from "@/shell/states";
import { PillboxSteps } from "./PillboxSteps";
import { useShownDay, WeekView } from "./WeekView";

/** Frame of the pages opened from a share link, without an account. */
export function SharedShell() {
  const { t } = useTranslation();
  const { lng } = useParams();
  const { data: session } = auth.useSession();
  return (
    <div className="min-h-dvh">
      <header className="border-b bg-card">
        <div className="mx-auto flex min-h-16 max-w-7xl flex-wrap items-center gap-2 px-4 py-2 sm:px-8">
          <Logo className="mr-auto" />
          <span className="flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-xs font-semibold text-muted-foreground"><Lock className="size-3.5" aria-hidden />{t("shared_page.read_only")}</span>
          <Button variant="outline" asChild><Link to={`/${lng}/${session ? "calendars" : "login"}`}>{t(session ? "invitation.see_calendars" : "shared_page.create_account")}</Link></Button>
        </div>
      </header>
      <main className="mx-auto flex max-w-7xl flex-col gap-5 px-4 py-6 sm:px-8 sm:py-8"><Outlet /></main>
    </div>
  );
}

function useShared(day: string) {
  const { sharedToken = "" } = useParams();
  return useQuery({ ...queries.share(sharedToken, weekDays(day)[0]), placeholderData: keepPreviousData, retry: (count, error) => errorStatus(error) !== 404 && count < 2 });
}

function Broken({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const { t } = useTranslation();
  if (errorStatus(error) !== 404) return <Failure error={error} onRetry={onRetry} />;
  return <Notice icon={TriangleAlert} tone="warning" title={t("shared_page.gone_title")}>{t("shared_page.gone_text")}</Notice>;
}

export function SharedWeek() {
  const { t } = useTranslation();
  const { day, show } = useShownDay();
  const shared = useShared(day);
  // An access can end while the page is open: what is in the cache must not stay on screen.
  if (shared.isError && (!shared.data || errorStatus(shared.error) === 404)) return <Broken error={shared.error} onRetry={() => void shared.refetch()} />;
  if (!shared.data) return <Skeleton><SharedWeek /></Skeleton>;
  return (
    <>
      <PageHeader title={shared.data.name}><Button asChild><Link to={`pillbox?week=${weekDays(day)[0]}`}><Pill />{t("pillbox.see")}</Link></Button></PageHeader>
      <WeekView intakes={shared.data.intakes} loading={shared.isPlaceholderData} day={day} onShow={show} />
    </>
  );
}

export function SharedPillbox() {
  const { lng, sharedToken } = useParams();
  const [params] = useSearchParams();
  const days = weekDays(dayIn(params.get("week")) ?? today());
  const shared = useShared(days[0]);
  if (shared.isError && (!shared.data || errorStatus(shared.error) === 404)) return <Broken error={shared.error} onRetry={() => void shared.refetch()} />;
  if (!shared.data || shared.isPlaceholderData) return <Skeleton><SharedPillbox /></Skeleton>;
  return <PillboxSteps intakes={shared.data.intakes} days={days} name={shared.data.name} back={`/${lng}/shared-token-calendar/${sharedToken}?day=${days.includes(today()) ? today() : days[0]}`} />;
}
