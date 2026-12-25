import { readPhone } from "@meditime/client";
import { useQuery } from "@tanstack/react-query";
import { Bell, Camera, Clock, Globe, Lightbulb, LogOut, Mail, MessageSquare, ShieldCheck, Smartphone, UserRound, UserX, X } from "lucide-react";
import { type FormEvent, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, Navigate, NavLink, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { LANGUAGES } from "@meditime/constants";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { auth, mutations, queries, queryClient, useAction, useErrorText } from "@/lib/client";
import { contactAddress } from "@/lib/contact";
import { themes, useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { Confirm } from "@/shell/Confirm";
import { Choice } from "@/shell/controls";
import { Field } from "@/shell/Field";
import { Line } from "@/shell/Line";
import { Panel } from "@/shell/Panel";
import { PersonAvatar } from "@/shell/PersonAvatar";
import { providers } from "@/shell/provider-logos";
import { PageHeader, useSignOut } from "@/shell/Shell";
import { Failure, Loading } from "@/shell/states";
import { restartTour } from "@/shell/Tour";
import { PhotoDialog } from "./PhotoDialog";

const sections = [
  { id: "account", icon: UserRound, Section: Account },
  { id: "reminders", icon: Bell, Section: Reminders },
  { id: "appearance", icon: Globe, Section: Appearance },
  { id: "security", icon: ShieldCheck, Section: Security },
] as const;

export default function Settings() {
  const { t } = useTranslation();
  const { lng, section } = useParams();
  const current = sections.find(({ id }) => id === section);
  if (!current) return <Navigate to={`/${lng}/settings/account`} replace />;
  return (
    <>
      <PageHeader title={t("preferences.title")} />
      <div className="grid gap-5 *:min-w-0 md:grid-cols-[13.5rem_minmax(0,1fr)] md:items-start">
        <nav aria-label={t("preferences.title")} className="grid grid-cols-2 gap-1 md:grid-cols-1">
          {sections.map(({ id, icon: Icon }) => (
            <NavLink key={id} to={`/${lng}/settings/${id}`} className={({ isActive }) => cn("flex min-h-11 items-center gap-3 rounded-lg px-3.5 py-2 text-sm font-semibold", isActive ? "bg-secondary text-secondary-foreground" : "text-muted-foreground hover:bg-accent")}>
              <Icon className="size-4.5 shrink-0" aria-hidden />{t(`preferences.${id}`)}
            </NavLink>
          ))}
        </nav>
        <div className="flex flex-col gap-5"><current.Section /></div>
      </div>
    </>
  );
}

function Account() {
  const { t } = useTranslation();
  const { lng } = useParams();
  const { data, refetch } = auth.useSession();
  const errorText = useErrorText();
  const signOut = useSignOut();
  const navigate = useNavigate();
  const user = data!.user;
  const [name, setName] = useState(user.name);
  const [busy, setBusy] = useState(false);
  const [cropping, setCropping] = useState<File | null>(null);
  const remove = useAction(mutations.deletePhoto());
  // The other members of a calendar are shown with their name and picture, this person included.
  const changed = async () => { await Promise.all([refetch(), queryClient.invalidateQueries()]); };
  const rename = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    const { error } = await auth.updateUser({ name: name.trim() }).catch(() => ({ error: { status: 0 } }));
    setBusy(false);
    if (error) return void toast.error(error.status ? errorText(null) : t("errors.network_error"));
    await changed();
    toast.success(t("preferences.saved"));
  };
  return (
    <>
      <Panel title={t("preferences.profile")} text={t("preferences.profile_text")}>
        <div className="flex flex-wrap items-center gap-4">
          <PersonAvatar person={user} className="size-18 [&_[data-slot=avatar-fallback]]:text-2xl" />
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" asChild>
              <label className="cursor-pointer focus-within:ring-[3px] focus-within:ring-ring/50">
                <Camera />{t(user.image ? "preferences.change_photo" : "preferences.add_photo")}
                <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(event) => { setCropping(event.target.files?.[0] ?? null); event.target.value = ""; }} />
              </label>
            </Button>
            {user.image && <Button variant="outline" disabled={remove.isPending} onClick={() => remove.mutate(undefined, { onSuccess: () => void changed() })}>{t("preferences.remove")}</Button>}
          </div>
        </div>
        <form onSubmit={(event) => void rename(event)} className="flex flex-wrap items-end gap-2.5">
          <Field className="flex-1 basis-56" label={t("preferences.name")} required maxLength={100} autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} />
          <Button className="h-11" disabled={busy || !name.trim() || name.trim() === user.name}>{t("calendar_week.save")}</Button>
        </form>
        <p className="text-sm break-words text-muted-foreground">{t("preferences.email", { email: user.email })}</p>
      </Panel>
      <Panel title={t("preferences.help")} text={t("preferences.delete_account")}>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => { restartTour(); void navigate(`/${lng}/calendars`); }}><Lightbulb />{t("visit.again")}</Button>
          <Button variant="outline" asChild><a href={`mailto:${contactAddress}`}><Mail />{t("preferences.write_us")}</a></Button>
          <Button variant="ghost" asChild><Link to={`/${lng}/privacy`}>{t("privacy.label")}</Link></Button>
          <Button variant="ghost" asChild><Link to={`/${lng}/terms`}>{t("terms.label")}</Link></Button>
        </div>
      </Panel>
      <Panel title={t("shell.sign_out")} text={t("preferences.sign_out_text")} side={<Button variant="outline" onClick={() => void signOut()}><LogOut />{t("shell.sign_out")}</Button>} />
      <DeleteAccount email={user.email} />
      {cropping && <PhotoDialog file={cropping} onClose={() => setCropping(null)} onSaved={async () => { await changed(); setCropping(null); }} />}
    </>
  );
}

/** The address is confirmed first: a link received by e-mail leads to the page that deletes. */
function DeleteAccount({ email }: { email: string }) {
  const { t } = useTranslation();
  const { lng } = useParams();
  const errorText = useErrorText();
  const [state, setState] = useState<"ready" | "asking" | "busy" | "sent">("ready");
  const send = async () => {
    setState("busy");
    const { error } = await auth.deleteUser({ callbackURL: `${location.origin}/${lng}/delete-account` }).catch(() => ({ error: { status: 0 } }));
    setState(error ? "ready" : "sent");
    if (error) toast.error(error.status === 429 ? t("errors.too_many_requests") : error.status ? errorText(null) : t("errors.network_error"));
  };
  return (
    <Panel title={t("preferences.delete")} text={t("preferences.delete_text")} side={state !== "sent" && <Button variant="outline" className="text-destructive" onClick={() => setState("asking")}><UserX />{t("preferences.delete")}</Button>}>
      {state === "sent" && <p role="status" className="rounded-lg bg-secondary p-3 text-sm break-words">{t("preferences.delete_sent", { email })}</p>}
      {(state === "asking" || state === "busy") && <Confirm title={t("preferences.delete_title")} action={t("preferences.delete_send")} keep={t("preferences.delete_keep")} busy={state === "busy"} onClose={() => setState("ready")} onConfirm={() => void send()}>{t("preferences.delete_text")}</Confirm>}
    </Panel>
  );
}

function Reminders() {
  const { t } = useTranslation();
  const { data: session } = auth.useSession();
  const settings = useQuery(queries.settings());
  const { data: devices = [] } = useQuery(queries.devices());
  const update = useAction(mutations.updateSettings());
  const [phoneOpen, setPhoneOpen] = useState(false);
  if (settings.isError && !settings.data) return <Failure error={settings.error} onRetry={() => void settings.refetch()} />;
  if (!settings.data) return <Loading />;
  // Shown as asked while it is being saved.
  const current = { ...settings.data, ...(update.isPending ? update.variables : null) };
  const toggle = (key: "pushEnabled" | "emailEnabled" | "smsEnabled", label: string) => (
    <Switch aria-label={label} checked={current[key]} disabled={update.isPending} onCheckedChange={(on) => update.mutate({ [key]: on })} />
  );
  const names = devices.map((device) => device.name ?? t(device.platform === "ios" ? "preferences.iphone" : "preferences.android"));
  return (
    <>
      <Panel title={t("preferences.how")} text={t("preferences.how_text")}>
        <ul className="-my-2 divide-y">
          <Line icon={Smartphone} title={t("preferences.phones")} text={names.length ? names.join(", ") : t("preferences.no_phone")}>{toggle("pushEnabled", t("preferences.phones"))}</Line>
          <Line icon={Mail} title={t("preferences.by_email")} text={session?.user.email}>{toggle("emailEnabled", t("preferences.by_email"))}</Line>
          <Line icon={MessageSquare} title={t("preferences.by_sms")} text={current.phone ?? t("preferences.sms_text")}>
            <Button variant="outline" size="sm" onClick={() => setPhoneOpen(true)}>{t(current.phone ? "prescription.edit" : "preferences.add_phone")}</Button>
            {current.phone && toggle("smsEnabled", t("preferences.by_sms"))}
          </Line>
        </ul>
      </Panel>
      <Panel title={t("preferences.when")}>
        <ul className="-my-2">
          <Line icon={Clock} title={t("preferences.time")} text={t("preferences.time_text")}>
            <Input
              key={settings.data.notificationTime} type="time" required aria-label={t("preferences.time")} className="w-36" defaultValue={settings.data.notificationTime.slice(0, 5)}
              onBlur={(event) => { const { value } = event.target; if (value && value !== settings.data.notificationTime.slice(0, 5)) update.mutate({ notificationTime: value, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }, { onSuccess: () => toast.success(t("preferences.saved")) }); }}
            />
          </Line>
        </ul>
      </Panel>
      {phoneOpen && <PhoneDialog phone={current.phone} onClose={() => setPhoneOpen(false)} />}
    </>
  );
}

function PhoneDialog({ phone, onClose }: { phone: string | null; onClose: () => void }) {
  const { t } = useTranslation();
  const [text, setText] = useState(phone ?? "");
  const [refused, setRefused] = useState(false);
  const update = useAction(mutations.updateSettings());
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const read = readPhone(text);
    if (!read) return setRefused(true);
    update.mutate(phone ? { phone: read } : { phone: read, smsEnabled: true }, { onSuccess: onClose });
  };
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader><DialogTitle>{t("preferences.phone_title")}</DialogTitle><DialogDescription>{t("preferences.phone_text")}</DialogDescription></DialogHeader>
          <Field label={t("preferences.phone")} type="tel" autoComplete="tel" placeholder="+32 470 12 34 56" autoFocus required value={text} error={refused ? t("preferences.phone_refused") : null} onChange={(event) => { setText(event.target.value); setRefused(false); }} />
          <DialogFooter>
            {phone && <Button type="button" variant="ghost" className="text-destructive sm:mr-auto" disabled={update.isPending} onClick={() => update.mutate({ phone: null, smsEnabled: false }, { onSuccess: onClose })}>{t("preferences.remove")}</Button>}
            <Button type="button" variant="outline" onClick={onClose}>{t("cancel")}</Button>
            <Button disabled={update.isPending || !text.trim()}>{t("calendar_week.save")}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Appearance() {
  const { t, i18n } = useTranslation();
  const [theme, setTheme] = useTheme();
  const { lng = "" } = useParams();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  return (
    <>
      <Panel title={t("preferences.look")} text={t("preferences.look_text")}>
        <Choice label={t("preferences.look")} className="max-w-md" value={theme} onChange={setTheme} options={themes.map((id) => ({ id, label: t(`preferences.${id}`) }))} />
      </Panel>
      <Panel title={t("preferences.language")}>
        <Select value={i18n.language} onValueChange={(code) => void navigate(`/${code}${pathname.slice(lng.length + 1)}`, { replace: true })}>
          <SelectTrigger aria-label={t("preferences.language")} className="w-full max-w-md"><SelectValue /></SelectTrigger>
          <SelectContent>{LANGUAGES.map(({ code, label }) => <SelectItem key={code} value={code}><span lang={code}>{label}</span></SelectItem>)}</SelectContent>
        </Select>
      </Panel>
    </>
  );
}

function Security() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  const errorText = useErrorText();
  const { data: enabled = [] } = useQuery(queries.signInProviders());
  const [confirming, setConfirming] = useState(false);
  const [removing, setRemoving] = useState<{ id: string; name: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const accounts = useQuery({
    queryKey: ["accounts"],
    queryFn: async () => {
      const { data, error } = await auth.listAccounts();
      if (error) throw new Error(error.message);
      return data.map(({ id, providerId }) => ({ id, provider: providerId }));
    },
  });
  if (accounts.isError && !accounts.data) return <Failure error={accounts.error} onRetry={() => void accounts.refetch()} />;
  if (!accounts.data) return <Loading />;
  const page = `${location.origin}${pathname}`;
  // The server wants a recent sign-in: whoever finds this page open must not add their own way in.
  const refused = ({ status }: { status: number }) => {
    if (status === 403) setConfirming(true);
    else toast.error(status ? errorText(null) : t("errors.network_error"));
  };
  const linked = (id: string) => accounts.data.find(({ provider }) => provider === id);
  const link = async (provider: (typeof providers)[number]["id"]) => {
    const { error } = await auth.linkSocial({ provider, callbackURL: page, errorCallbackURL: page }).catch(() => ({ error: { status: 0 } }));
    if (error) refused(error);
  };
  const unlink = async (accountId: string) => {
    setBusy(true);
    const { error } = await auth.unlinkAccount({ accountId }).catch(() => ({ error: { status: 0 } }));
    setBusy(false);
    setRemoving(null);
    if (error) return refused(error);
    await accounts.refetch();
  };
  // One set up on this server, or already linked before it was removed.
  const shown = providers.filter(({ id }) => enabled.includes(id) || linked(id));
  return (
    <>
      {linked("credential") ? <Password /> : <FirstPassword />}
      {shown.length > 0 && (
        <Panel title={t("preferences.linked")} text={t("preferences.linked_text")}>
          {params.has("error") && <p role="alert" className="rounded-lg bg-warning p-3 text-sm text-warning-foreground">{t(params.get("error") === "account_already_linked_to_different_user" ? "preferences.link_taken" : "preferences.link_failed")}</p>}
          <ul className="-my-2 divide-y">
            {shown.map(({ id, name, logo }) => (
              <li key={id} className="flex min-h-15 items-center gap-3 py-2 [&>svg]:size-6">
                {logo}<strong className="flex-1">{name}</strong>
                {linked(id)
                  ? <><span className="rounded-full bg-green-100 px-3 py-1 text-sm font-semibold text-green-800 dark:bg-green-950 dark:text-green-300">{t("preferences.is_linked")}</span><Button variant="ghost" size="icon" aria-label={t("sharing.remove", { name })} onClick={() => setRemoving({ id: linked(id)!.id, name })}><X /></Button></>
                  : <Button variant="outline" onClick={() => void link(id)}>{t("preferences.link")}</Button>}
              </li>
            ))}
          </ul>
        </Panel>
      )}
      {removing && <Confirm title={t("sharing.remove_title", { name: removing.name })} action={t("preferences.remove")} busy={busy} onClose={() => setRemoving(null)} onConfirm={() => void unlink(removing.id)}>{t("preferences.unlink_text")}</Confirm>}
      {confirming && <SignInAgain page={page} onClose={() => setConfirming(false)} />}
    </>
  );
}

/** Opening the link received by e-mail makes the recent sign-in that the server asks for. */
function SignInAgain({ page, onClose }: { page: string; onClose: () => void }) {
  const { t } = useTranslation();
  const { data } = auth.useSession();
  const errorText = useErrorText();
  const [state, setState] = useState<"ready" | "busy" | "sent">("ready");
  const email = data!.user.email;
  const send = async () => {
    setState("busy");
    const { error } = await auth.signIn.magicLink({ email, callbackURL: page, errorCallbackURL: page }).catch(() => ({ error: { status: 0 } }));
    setState(error ? "ready" : "sent");
    if (error) toast.error(error.status === 429 ? t("errors.too_many_requests") : error.status ? errorText(null) : t("errors.network_error"));
  };
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader><DialogTitle>{t("preferences.confirm_you")}</DialogTitle><DialogDescription>{t("preferences.confirm_you_text")}</DialogDescription></DialogHeader>
        {state === "sent"
          ? <p role="status" className="rounded-lg bg-secondary p-3 text-sm break-words">{t("preferences.confirm_you_sent", { email })}</p>
          : <DialogFooter><Button variant="outline" onClick={onClose}>{t("cancel")}</Button><Button disabled={state === "busy"} onClick={() => void send()}><Mail />{t("preferences.confirm_you_send")}</Button></DialogFooter>}
      </DialogContent>
    </Dialog>
  );
}

function Password() {
  const { t } = useTranslation();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [state, setState] = useState<"ready" | "busy" | "wrong" | "offline" | "limited">("ready");
  const change = async (event: FormEvent) => {
    event.preventDefault();
    setState("busy");
    // Whoever knew the previous one must not stay signed in elsewhere.
    const { error } = await auth.changePassword({ currentPassword: current, newPassword: next, revokeOtherSessions: true }).catch(() => ({ error: { status: 0 } }));
    if (error) return setState(error.status === 400 ? "wrong" : error.status === 429 ? "limited" : "offline");
    setState("ready");
    setCurrent("");
    setNext("");
    toast.success(t("preferences.password_changed"));
  };
  return (
    <Panel title={t("sign_in.password")} text={t("new_password.rule")}>
      <form onSubmit={(event) => void change(event)} className="flex flex-wrap items-start gap-2.5">
        <Field className="flex-1 basis-56" label={t("preferences.current_password")} type="password" autoComplete="current-password" required value={current} error={state === "wrong" ? t("preferences.wrong_password") : null} onChange={(event) => setCurrent(event.target.value)} />
        <Field className="flex-1 basis-56" label={t("preferences.new_password")} type="password" autoComplete="new-password" required minLength={8} maxLength={128} value={next} error={state === "offline" ? t("errors.network_error") : state === "limited" ? t("errors.too_many_requests") : null} onChange={(event) => setNext(event.target.value)} />
        <Button className="h-11 sm:mt-6.5" disabled={state === "busy"}>{t("preferences.change")}</Button>
      </form>
      <div><EmailedPassword label={t("sign_in.forgot")} /></div>
    </Panel>
  );
}

/** For an account opened with a link or a provider: the address is confirmed again before it gets a password. */
function FirstPassword() {
  const { t } = useTranslation();
  return <Panel title={t("sign_in.password")} text={t("preferences.no_password")}><div><EmailedPassword label={t("preferences.choose_password")} /></div></Panel>;
}

function EmailedPassword({ label }: { label: string }) {
  const { t } = useTranslation();
  const { lng } = useParams();
  const { data } = auth.useSession();
  const errorText = useErrorText();
  const [state, setState] = useState<"ready" | "busy" | "sent">("ready");
  const email = data!.user.email;
  const send = async () => {
    setState("busy");
    const { error } = await auth.requestPasswordReset({ email, redirectTo: `${location.origin}/${lng}/reset-password-confirm` }).catch(() => ({ error: { status: 0 } }));
    setState(error ? "ready" : "sent");
    if (error) toast.error(error.status === 429 ? t("errors.too_many_requests") : error.status ? errorText(null) : t("errors.network_error"));
  };
  if (state === "sent") return <p role="status" className="rounded-lg bg-secondary p-3 text-sm break-words">{t("preferences.password_sent", { email })}</p>;
  return <Button type="button" variant="secondary" className="h-auto min-h-10 py-2 whitespace-normal" disabled={state === "busy"} onClick={() => void send()}><Mail />{label}</Button>;
}
