import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation, useParams } from "react-router-dom";
import { enabledLanguageCodes } from "@meditime/config";
import { DEFAULT_LANG } from "@meditime/constants";
import { auth, onAccount } from "@/lib/client";
import { Page } from "@/lib/pages";
import { nextPath } from "@/lib/next-path";
import { usePageMeta, useTakeOver } from "@/lib/page-meta";
import Home from "@/screens/Home";
import { Privacy, Terms } from "@/screens/Legal";
import NewPassword from "@/screens/NewPassword";
import SignIn from "@/screens/SignIn";
import { NoConnection, NotFound, Skeleton } from "@/shell/states";
import { Logo } from "@/shell/PageHeader";

/** Every address starts with a language: `/fr/calendars`. Others are sent to the person's own. */
function Language() {
  const { lng = "" } = useParams();
  const { pathname, search, hash } = useLocation();
  const { i18n } = useTranslation();
  const known = enabledLanguageCodes.includes(lng);
  useEffect(() => {
    if (known && i18n.language !== lng) void i18n.changeLanguage(lng);
  }, [known, lng, i18n]);
  usePageMeta(pathname.slice(lng.length + 1));
  if (known) return i18n.language === lng ? <Outlet /> : null;
  const own = i18n.language?.split("-")[0];
  return <Navigate to={`/${enabledLanguageCodes.includes(own) ? own : DEFAULT_LANG}${pathname}${search}${hash}`} replace />;
}

/** Guards the pages of an account, and those that make no sense once signed in. */
function Session({ signedIn, shell = signedIn }: { signedIn: boolean; shell?: boolean }) {
  const { lng } = useParams();
  const { pathname, search } = useLocation();
  const { data, isPending, error, refetch } = auth.useSession();
  const userId = isPending || error ? undefined : (data?.user.id ?? null);
  // During render, not in an effect: screens below must never read the previous account's cache.
  onAccount(userId);
  useTakeOver(!isPending);
  // While the session is read: already the frame and the skeleton of the page asked for, the very one the page
  // draws while its data comes, so that nothing changes when it takes over. Signing in is a form, quick to come.
  if (isPending) {
    if (!signedIn) return null;
    const page = <Skeleton><Outlet /></Skeleton>;
    return !shell ? page : (
      <div className="min-h-dvh">
        <header className="sticky top-0 z-40 border-b bg-card"><div className="mx-auto flex h-16 max-w-7xl items-center px-4 sm:px-8"><Logo /></div></header>
        <main className="mx-auto flex max-w-7xl flex-col gap-5 px-4 py-6 sm:px-8 sm:py-8">{page}</main>
      </div>
    );
  }
  if (error && !data) return <NoConnection onRetry={() => void refetch()} />;
  if (signedIn && !data) return <Navigate to={`/${lng}/login?next=${encodeURIComponent(pathname + search)}`} replace />;
  if (!signedIn && data) return <Navigate to={nextPath(search) ?? `/${lng}/calendars`} replace />;
  return shell ? <Page name="SignedInShell" user={data!.user} /> : <Outlet />;
}

export default function Root() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Language />} />
        <Route path="/:lng" element={<Language />}>
          <Route element={<Session signedIn={false} />}>
            <Route index element={<Home />} />
            <Route path="home" element={<Home />} />
            <Route path="login" element={<SignIn />} />
          </Route>
          <Route path="privacy" element={<Privacy />} />
          <Route path="terms" element={<Terms />} />
          <Route path="reset-password-confirm" element={<NewPassword />} />
          <Route element={<Session signedIn />}>
            <Route path="calendars" element={<Page name="CalendarList" />} />
            <Route path="add-calendar" element={<Page name="NewCalendar" />} />
            <Route path="calendar/:calendarId" element={<Page name="CalendarWeek" />} />
            <Route path="calendar/:calendarId/boxes" element={<Page name="Medicines" />} />
            <Route path="calendar/:calendarId/prescription" element={<Page name="Prescription" />} />
            <Route path="calendar/:calendarId/stock-alerts" element={<Page name="Shopping" />} />
            <Route path="notifications" element={<Page name="Notifications" />} />
            <Route path="accept-invite" element={<Page name="Invitation" />} />
            <Route path="settings/:section?" element={<Page name="Settings" />} />
            <Route path="delete-account" element={<Page name="DeleteAccount" />} />
            <Route path="calendar/:calendarId/settings" element={<Page name="CalendarSettings" />} />
            <Route path="calendar/:calendarId/share" element={<Page name="Sharing" />} />
            <Route path="calendar/:calendarId/agenda" element={<Page name="Agenda" />} />
            <Route path="calendar/:calendarId/pillbox-uses" element={<Page name="PillboxHistory" />} />
            <Route path="calendar/:calendarId/missed-intakes" element={<Page name="MissedIntake" />} />
            <Route path="calendar/:calendarId/missed-intakes/days" element={<Page name="MissedDays" />} />
          </Route>
          <Route element={<Session signedIn shell={false} />}>
            <Route path="calendar/:calendarId/pillbox" element={<Page name="Pillbox" />} />
          </Route>
          <Route path="shared-token-calendar/:sharedToken" element={<Page name="SharedShell" />}>
            <Route index element={<Page name="SharedWeek" />} />
          </Route>
          <Route path="shared-token-calendar/:sharedToken/pillbox" element={<Page name="SharedPillbox" />} />
          {/* Addresses of the previous site, still present in e-mails and bookmarks. */}
          {["auth/callback", "shared-calendars", "add-calendar/review"].map((path) => <Route key={path} path={path} element={<To path="calendars" />} />)}
          {["register", "reset-password", "verify-email"].map((path) => <Route key={path} path={path} element={<To path="login" />} />)}
          {["", "/boxes", "/pillbox", "/stock-alerts", "/pillbox-uses", "/missed-intakes", "/settings"].map((page) => (
            <Route key={page} path={`shared-user-calendar/:calendarId${page}`} element={<To path="calendar" page={page} />} />
          ))}
          {["calendar", "shared-user-calendar"].map((root) => <Route key={root} path={`${root}/:calendarId/ics-tokens`} element={<To path="calendar" page="/agenda" />} />)}
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

function To({ path, page = "" }: { path: string; page?: string }) {
  const { lng, calendarId } = useParams();
  return <Navigate to={`/${lng}/${path}${calendarId ? `/${calendarId}${page}` : ""}`} replace />;
}
