import { CalendarDays, ChevronLeft, LogOut, Pill } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link, NavLink, Outlet, useParams } from "react-router-dom";
import { toast } from "sonner";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { auth } from "@/lib/client";
import { cn } from "@/lib/utils";

export function Logo({ className }: { className?: string }) {
  const { t } = useTranslation();
  return (
    <span className={cn("flex items-center gap-2 text-xl font-extrabold tracking-tight text-primary dark:text-secondary-foreground", className)}>
      <Pill className="size-6" strokeWidth={2.4} aria-hidden />{t("app.name")}
    </span>
  );
}

type User = { name: string; email: string; image?: string | null };

export function SignedInShell({ user }: { user: User }) {
  const { t } = useTranslation();
  const { lng } = useParams();
  // Accounts opened from an e-mailed link have no name yet.
  const name = user.name || user.email.split("@")[0];
  const initials = name.split(/[\s._-]+/).slice(0, 2).map((word) => word.charAt(0).toUpperCase()).join("");
  const signOut = async () => {
    const { error } = await auth.signOut();
    if (error) toast.error(t("errors.network_error"));
  };
  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-40 border-b bg-card">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-2 px-4 sm:px-8">
          <Link to={`/${lng}/calendars`} className="mr-4 rounded-md"><Logo /></Link>
          <nav className="hidden sm:block">
            <NavLink
              to={`/${lng}/calendars`}
              className={({ isActive }) => cn("flex h-10 items-center gap-2 rounded-lg px-3.5 text-sm font-semibold", isActive ? "bg-secondary text-secondary-foreground" : "text-muted-foreground hover:bg-accent")}
            >
              <CalendarDays className="size-4" aria-hidden />{t("calendar_list.title")}
            </NavLink>
          </nav>
          <DropdownMenu>
            <DropdownMenuTrigger aria-label={t("shell.account_menu")} className="ml-auto flex h-10 items-center gap-2 rounded-full border bg-card py-1 pr-1 pl-1 hover:bg-accent sm:pl-3.5">
              <span className="hidden max-w-40 truncate text-sm font-semibold sm:block">{name}</span>
              <Avatar className="size-8">
                <AvatarImage src={user.image ?? undefined} alt="" />
                <AvatarFallback className="bg-secondary text-xs font-bold text-secondary-foreground">{initials}</AvatarFallback>
              </Avatar>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-56">
              <DropdownMenuLabel className="truncate font-normal text-muted-foreground">{user.email}</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => void signOut()}><LogOut />{t("shell.sign_out")}</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>
      <main className="mx-auto flex max-w-7xl flex-col gap-5 px-4 py-6 sm:px-8 sm:py-8"><Outlet /></main>
    </div>
  );
}

/** Title of a page, with the way back and its actions. */
/** `menu` stays beside the title on a phone, where the buttons go below. */
export function PageHeader({ title, back, menu, children }: { title: string; back?: { to: string; label: string }; menu?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end gap-3">
      <div className="min-w-0 flex-1 basis-52">
        {back && <Link to={back.to} className="inline-flex items-center gap-1 rounded text-sm font-semibold text-muted-foreground hover:text-foreground"><ChevronLeft className="size-4" aria-hidden />{back.label}</Link>}
        <h1 className="mt-0.5 text-[1.75rem] leading-tight font-extrabold tracking-tight break-words">{title}</h1>
      </div>
      {children && <div className="order-1 flex w-full flex-wrap gap-2 sm:order-none sm:w-auto">{children}</div>}
      {menu}
    </div>
  );
}
