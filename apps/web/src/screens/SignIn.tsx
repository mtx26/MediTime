import { useQuery } from "@tanstack/react-query";
import { KeyRound, Mail } from "lucide-react";
import { type FormEvent, type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useParams, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { auth, queries } from "@/lib/client";
import { nextPath } from "@/lib/next-path";
import { Field } from "@/shell/Field";
import { providers } from "@/shell/provider-logos";
import { Logo } from "@/shell/PageHeader";
import { Notice } from "@/shell/states";

/**
 * One entrance for everybody: an e-mail address receives a link, which also opens the
 * account the first time. Nothing here tells whether an address already has one.
 */
export default function SignIn() {
  const { t } = useTranslation();
  const { lng } = useParams();
  const { search } = useLocation();
  const [params] = useSearchParams();
  const [step, setStep] = useState<"email" | "sent" | "password" | "reset-sent">("email");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { data: enabled = [] } = useQuery(queries.signInProviders());

  const page = (path: string) => `${location.origin}${path}`;
  const signedInPage = page(nextPath(search) ?? `/${lng}/calendars`);
  // A refused link or provider comes back here with `error` in the address.
  const failedPage = page(`/${lng}/login`);

  /** Runs one request to the auth API and shows why it failed, in place. */
  const run = async (request: () => Promise<{ error: { status: number; code?: string } | null }>, done?: () => void) => {
    setBusy(true);
    setError(null);
    const failed = await request().then((r) => r.error, () => ({ status: 0, code: undefined }));
    setBusy(false);
    if (!failed) return done?.();
    setError(t(
      failed.code === "EMAIL_NOT_VERIFIED" ? "sign_in.confirm_first"
      : failed.status === 401 ? "sign_in.wrong_password"
      : failed.status === 429 ? "errors.too_many_requests"
      : failed.status === 0 ? "errors.network_error"
      : "errors.internal_error",
    ));
  };
  const sendLink = () => run(
    () => auth.signIn.magicLink({ email, callbackURL: signedInPage, newUserCallbackURL: signedInPage, errorCallbackURL: failedPage }),
    () => setStep("sent"),
  );
  // The session hook notices the new session and leaves this page.
  const signIn = () => run(() => auth.signIn.email({ email, password }));
  const sendReset = () => run(
    () => auth.requestPasswordReset({ email, redirectTo: page(`/${lng}/reset-password-confirm`) }),
    () => setStep("reset-sent"),
  );
  const go = (next: typeof step) => { setError(null); setStep(next); };
  const submit = (action: () => Promise<void>) => (event: FormEvent) => { event.preventDefault(); void action(); };

  if (step === "sent" || step === "reset-sent") {
    return (
      <Plain>
        <Notice
          icon={Mail}
          title={t("sign_in.check_email")}
          actions={step === "sent" ? (
            <>
              <Button variant="ghost" disabled={busy} onClick={() => void sendLink()}>{t("sign_in.send_again")}</Button>
              <Button variant="outline" onClick={() => go("password")}><KeyRound />{t("sign_in.use_password")}</Button>
            </>
          ) : <Button variant="outline" onClick={() => go("password")}>{t("back")}</Button>}
        >
          <p>{t(step === "sent" ? "sign_in.link_sent" : "sign_in.reset_sent", { email })}</p>
          {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
        </Notice>
      </Plain>
    );
  }

  if (step === "password") {
    return (
      <Plain>
        <form onSubmit={submit(signIn)} className="mx-auto mt-[12vh] flex w-full max-w-sm flex-col gap-4 px-4">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">{t("sign_in.password")}</h1>
            <p className="mt-1 text-muted-foreground">{email}</p>
          </div>
          {/* Lets password managers know which account this is. */}
          <input type="email" autoComplete="username" value={email} readOnly hidden />
          <Field label={t("sign_in.password")} type="password" autoComplete="current-password" required autoFocus value={password} onChange={(e) => setPassword(e.target.value)} error={error} />
          <Button size="lg" disabled={busy}>{t("sign_in.submit")}</Button>
          <Button type="button" variant="ghost" disabled={busy} onClick={() => void sendReset()}>{t("sign_in.forgot")}</Button>
          <Button type="button" variant="ghost" onClick={() => go("email")}>{t("back")}</Button>
        </form>
      </Plain>
    );
  }

  const offered = providers.filter((p) => enabled.includes(p.id));
  return (
    <div className="grid min-h-dvh bg-background lg:grid-cols-[1.2fr_1fr]">
      <aside className="hidden flex-col bg-secondary p-14 lg:flex">
        <Logo />
        <div className="my-auto max-w-md">
          <div className="mb-8 flex gap-4">{["1.00", "0.50"].map((pill) => <img key={pill} src={`/icons/pills/${pill}_pills.svg`} alt="" className="size-20" />)}</div>
          <p className="text-4xl leading-tight font-extrabold tracking-tight text-balance">{t("sign_in.pitch")}</p>
          <p className="mt-4 text-lg leading-relaxed text-muted-foreground">{t("sign_in.pitch_text")}</p>
        </div>
      </aside>
      <main className="mx-auto flex w-full max-w-sm flex-col justify-center gap-5 px-4 py-10">
        <Logo className="mb-6 lg:hidden" />
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">{t("sign_in.welcome")}</h1>
          <p className="mt-1 text-muted-foreground">{t("sign_in.first_time")}</p>
        </div>
        {params.has("reset") && <p role="status" className="rounded-lg bg-secondary p-3 text-sm">{t("sign_in.password_changed")}</p>}
        {params.has("deleted") && <p role="status" className="rounded-lg bg-secondary p-3 text-sm">{t("preferences.deleted")}</p>}
        {params.has("error") && !error && <p role="alert" className="rounded-lg bg-warning p-3 text-sm text-warning-foreground">{t("sign_in.link_refused")}</p>}
        <form onSubmit={submit(sendLink)} className="flex flex-col gap-4">
          <Field label={t("sign_in.email")} type="email" autoComplete="username" placeholder={t("sign_in.email_example")} required value={email} onChange={(e) => setEmail(e.target.value.trim())} error={error} />
          <Button size="lg" disabled={busy}>{t("sign_in.continue")}</Button>
        </form>
        {offered.length > 0 && (
          <>
            <div className="flex items-center gap-3 text-sm text-muted-foreground before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border">{t("sign_in.or")}</div>
            <div className="grid grid-cols-2 gap-2">
              {offered.map(({ id, name, logo }) => (
                <Button key={id} variant="outline" size="lg" className="text-sm" disabled={busy} onClick={() => void run(() => auth.signIn.social({ provider: id, callbackURL: signedInPage, errorCallbackURL: failedPage }))}>
                  {logo}{name}
                </Button>
              ))}
            </div>
          </>
        )}
      </main>
    </div>
  );
}

/** Pages before an account is open: the logo, then their content. */
export function Plain({ children }: { children: ReactNode }) {
  return <div className="min-h-dvh"><header className="p-6 sm:px-8"><Logo /></header><main>{children}</main></div>;
}
