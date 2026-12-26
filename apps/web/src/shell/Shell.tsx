import { Bell as BellIcon, CalendarDays, LogOut, Settings as SettingsIcon } from "lucide-react";
import { deviceSettings } from "@meditime/client";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Link, NavLink, Outlet, useParams } from "react-router-dom";
import { toast } from "sonner";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { auth, mutations, queries } from "@/lib/client";
import { cn } from "@/lib/utils";
import { Logo } from "./PageHeader";
import { nameOf, PersonAvatar } from "./PersonAvatar";

type User = { name: string; email: string; image?: string | null };

const tab = ({ isActive }: { isActive: boolean }) => cn("flex h-10 items-center gap-2 rounded-lg px-3.5 text-sm font-semibold", isActive ? "bg-secondary text-secondary-foreground" : "text-muted-foreground hover:bg-accent");

/** Notifications, and how many are new. An icon alone on a phone. */
function Bell() {
  const { t } = useTranslation();
  const { lng } = useParams();
  const { data = [] } = useQuery(queries.notifications());
  const unread = data.filter((n) => !n.readAt).length;
  return (
    <NavLink to={`/${lng}/notifications`} data-tour="bell" aria-label={unread ? `${t("notice.title")}, ${t("notice.unread", { count: unread })}` : t("notice.title")} className={(state) => cn(tab(state), "max-sm:px-3")}>
      <span className="relative"><BellIcon className="size-4 max-sm:size-5" aria-hidden />{unread > 0 && <span aria-hidden className="absolute -top-2 -right-2 grid h-4 min-w-4 place-items-center rounded-full bg-destructive px-1 text-[0.625rem] leading-none font-bold text-white">{unread > 9 ? "9+" : unread}</span>}</span>
      <span className="max-sm:hidden">{t("notice.title")}</span>
    </NavLink>
  );
}

export function useSignOut() {
  const { t } = useTranslation();
  return async () => {
    const { error } = await auth.signOut();
    if (error) toast.error(t("errors.network_error"));
  };
}

/** Reminders are sent at an hour of the person's day, in their language: the server learns both from here. */
function useDeviceSettings() {
  const { i18n } = useTranslation();
  const { data } = useQuery(queries.settings());
  const { mutate } = useMutation(mutations.updateSettings());
  const news = JSON.stringify(deviceSettings(data, i18n.language));
  useEffect(() => { if (news !== "null") mutate(JSON.parse(news) as Parameters<typeof mutate>[0]); }, [news, mutate]);
}

export function SignedInShell({ user }: { user: User }) {
  const { t } = useTranslation();
  const { lng } = useParams();
  const name = nameOf(user);
  const signOut = useSignOut();
  useDeviceSettings();
  return (
    <div className="min-h-dvh">
      <a href="#content" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:font-semibold focus:text-primary-foreground">{t("shell.skip")}</a>
      <header className="sticky top-0 z-40 border-b bg-card">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-2 px-4 sm:px-8">
          <Link to={`/${lng}/calendars`} className="mr-4 rounded-md"><Logo /></Link>
          <nav className="flex flex-1 gap-1 max-sm:justify-end">
            <NavLink to={`/${lng}/calendars`} className={(state) => cn(tab(state), "max-sm:hidden")}><CalendarDays className="size-4" aria-hidden />{t("calendar_list.title")}</NavLink>
            <Bell />
          </nav>
          <DropdownMenu>
            <DropdownMenuTrigger data-tour="account" aria-label={t("shell.account_menu")} className="flex h-10 items-center gap-2 rounded-full border bg-card py-1 pr-1 pl-1 hover:bg-accent sm:pl-3.5">
              <span className="hidden max-w-40 truncate text-sm font-semibold sm:block">{name}</span>
              <PersonAvatar person={user} />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-56">
              <DropdownMenuLabel className="truncate font-normal text-muted-foreground">{user.email}</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild><Link to={`/${lng}/settings`}><SettingsIcon />{t("preferences.title")}</Link></DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void signOut()}><LogOut />{t("shell.sign_out")}</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>
      <main id="content" tabIndex={-1} className="mx-auto flex max-w-7xl scroll-mt-20 flex-col gap-5 px-4 py-6 outline-none sm:px-8 sm:py-8"><Outlet /></main>
    </div>
  );
}
