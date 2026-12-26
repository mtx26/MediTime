import { today, weekDays } from "@meditime/client";
import { Pill, TriangleAlert, Users } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link, Navigate, useLocation, useParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useFormat } from "@/lib/format";
import { PillIcons } from "@/shell/PillIcons";
import { Logo } from "@/shell/PageHeader";

const strengths = [
  { id: "guided", icon: Pill },
  { id: "stock", icon: TriangleAlert },
  { id: "together", icon: Users },
] as const;

/**
 * What MediTime is, for those who do not know it yet. On a phone, the bare address of the site is typed
 * by people who come to use it: they get the sign-in page. `/fr/home`, which a search leads to, stays:
 * search engines visit as a phone, and would never see it otherwise.
 */
export default function Home() {
  const { t } = useTranslation();
  const { lng } = useParams();
  const { pathname } = useLocation();
  if (!pathname.endsWith("/home") && window.matchMedia("(max-width: 639px)").matches) return <Navigate to={`/${lng}/login`} replace />;
  const login = `/${lng}/login`;
  const create = <Button size="lg" asChild><Link to={login}>{t("landing.create")}</Link></Button>;
  return (
    <div className="min-h-dvh bg-card">
      <header className="border-b">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-5 sm:px-8">
          <Logo className="mr-auto" />
          <Button variant="ghost" asChild><Link to={login}>{t("landing.sign_in")}</Link></Button>
          <Button asChild className="max-sm:hidden"><Link to={login}>{t("landing.create_short")}</Link></Button>
        </div>
      </header>
      <main>
        <div className="bg-background">
          <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 py-10 sm:px-8 sm:py-16 lg:grid-cols-2 lg:py-20">
            <div>
              <h1 className="text-4xl leading-[1.1] sm:text-5xl font-extrabold tracking-tight text-balance">{t("landing.title")}</h1>
              <p className="mt-5 text-lg leading-relaxed text-pretty text-muted-foreground">{t("landing.text")}</p>
              <div className="mt-7 flex flex-wrap gap-3">{create}<Button size="lg" variant="outline" asChild><Link to={login}>{t("landing.sign_in")}</Link></Button></div>
            </div>
            <Example />
          </div>
        </div>
        <div className="mx-auto flex max-w-6xl flex-col gap-12 px-5 py-12 sm:gap-16 sm:px-8 sm:py-16">
          <ul className="grid gap-10 md:grid-cols-3">
            {strengths.map(({ id, icon: Icon }) => (
              <li key={id}>
                <span className="grid size-11 place-items-center rounded-xl bg-secondary text-secondary-foreground"><Icon className="size-5.5" aria-hidden /></span>
                <h2 className="mt-4 text-xl font-bold">{t(`landing.${id}`)}</h2>
                <p className="mt-1.5 leading-relaxed text-muted-foreground">{t(`landing.${id}_text`)}</p>
              </li>
            ))}
          </ul>
          <section className="flex flex-wrap items-center justify-between gap-6 rounded-2xl bg-secondary p-6 sm:p-10">
            <div className="max-w-xl"><h2 className="text-2xl font-extrabold tracking-tight">{t("landing.prescription")}</h2><p className="mt-1.5 text-lg text-muted-foreground">{t("landing.prescription_text")}</p></div>
            {create}
          </section>
          <div className="grid gap-10 md:grid-cols-2">
            {(["everywhere", "privacy"] as const).map((id) => <section key={id}><h2 className="text-2xl font-extrabold tracking-tight">{t(`landing.${id}`)}</h2><p className="mt-1.5 leading-relaxed text-muted-foreground">{t(`landing.${id}_text`)}</p></section>)}
          </div>
          <footer className="flex flex-wrap items-center gap-6 border-t pt-6 text-sm text-muted-foreground">
            <span className="mr-auto">{t("app.name")}</span>
            <Link to={`/${lng}/privacy`} className="underline underline-offset-4 hover:text-foreground">{t("privacy.label")}</Link>
            <Link to={`/${lng}/terms`} className="underline underline-offset-4 hover:text-foreground">{t("terms.label")}</Link>
          </footer>
        </div>
      </main>
    </div>
  );
}

/** The guided pillbox as it looks once signed in, for one medicine taken every other day. */
function Example() {
  const { t } = useTranslation();
  const format = useFormat();
  return (
    <figure aria-label={t("landing.example")} className="overflow-hidden rounded-2xl bg-card shadow-2xl ring-1 ring-border">
      <p className="bg-red-600 py-2.5 text-center text-lg font-bold text-white">{t("morning")}</p>
      <p className="bg-neutral-950 py-3 text-center text-xl font-bold text-white">Bisoprolol ({format.dose(2.5)})</p>
      <ol className="grid grid-cols-7 gap-1 p-3 pb-6 sm:gap-2 sm:p-5 sm:pb-8">
        {weekDays(today()).map((day, i) => (
          <li key={day} className="text-center text-sm font-bold">
            {format.weekday(day)}
            <div className="mt-2 grid aspect-square place-items-center rounded-xl border bg-background p-1">{i % 2 === 0 && <PillIcons count={1} bare />}</div>
          </li>
        ))}
      </ol>
    </figure>
  );
}
