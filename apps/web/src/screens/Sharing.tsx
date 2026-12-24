import { addDays, today } from "@meditime/client";
import { useQuery } from "@tanstack/react-query";
import { Copy, LogOut, Plus, Trash2, X, Link as LinkIcon } from "lucide-react";
import { type FormEvent, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { auth, mutations, queries, useAction } from "@/lib/client";
import { useCopy } from "@/lib/copy";
import { useFormat } from "@/lib/format";
import { Confirm } from "@/shell/Confirm";
import { Radios } from "@/shell/controls";
import { DayGrid } from "@/shell/DayPicker";
import { Field } from "@/shell/Field";
import { Line } from "@/shell/Line";
import { nameOf, PersonAvatar } from "@/shell/PersonAvatar";
import { PageHeader } from "@/shell/Shell";
import { Failure, Loading } from "@/shell/states";

const roles = ["viewer", "editor", "admin"] as const;
type Role = (typeof roles)[number];
type Member = { id: string; role: Role | "owner"; name: string | null; email: string; image: string | null; acceptedAt: string | null; userId: string | null };
type SharedLink = { id: string; token: string | null; expiresAt: string | null; lastAccessedAt: string | null };

export default function Sharing() {
  const { calendarId = "", lng } = useParams();
  const { t } = useTranslation();
  const [inviting, setInviting] = useState(false);
  const calendar = useQuery(queries.calendar(calendarId));
  const members = useQuery(queries.members(calendarId));
  const failed = [calendar, members].find((query) => query.isError && !query.data);
  if (failed) return <Failure error={failed.error} onRetry={() => { void calendar.refetch(); void members.refetch(); }} />;
  if (!calendar.data || !members.data) return <Loading />;

  const { role } = calendar.data;
  const manages = role === "owner" || role === "admin";
  return (
    <>
      <PageHeader title={t("sharing.title")} back={{ to: `/${lng}/calendar/${calendarId}`, label: calendar.data.name }} />
      <div className="grid items-start gap-5 *:min-w-0 lg:grid-cols-[1.45fr_1fr]">
        <section className="rounded-xl border bg-card p-5 pb-2 shadow-xs">
          <h2 className="text-lg font-bold">{t("sharing.members")}</h2>
          <ul className="divide-y">
            {members.data.map((member) => <Person key={member.id} calendarId={calendarId} member={member} manages={manages} />)}
            {manages && (
              <li>
                <button type="button" onClick={() => setInviting(true)} className="flex w-full items-center gap-3.5 rounded-md py-3.5 font-bold text-secondary-foreground outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50">
                  <span className="grid size-10 place-items-center rounded-xl bg-secondary"><Plus className="size-5" aria-hidden /></span>{t("sharing.invite")}
                </button>
              </li>
            )}
          </ul>
        </section>
        {manages && <Links calendarId={calendarId} />}
      </div>
      {role !== "owner" && <LeaveButton calendarId={calendarId} name={calendar.data.name} />}
      {inviting && <Invite calendarId={calendarId} onClose={() => setInviting(false)} />}
    </>
  );
}

function Person({ calendarId, member, manages }: { calendarId: string; member: Member; manages: boolean }) {
  const { t } = useTranslation();
  const { data: session } = auth.useSession();
  const [removing, setRemoving] = useState(false);
  const update = useAction(mutations.updateMember(calendarId));
  const remove = useAction(mutations.removeMember(calendarId));
  const pending = !member.acceptedAt;
  const self = member.userId !== null && member.userId === session?.user.id;
  const name = pending ? member.email : nameOf(member);
  const can = (role: Role) => t(`sharing.can_${role}`);
  // Leaving has its own button, and nobody lowers their own role by accident.
  const editable = manages && member.role !== "owner" && !self;
  return (
    <li className="flex flex-wrap items-center gap-x-3.5 gap-y-2 py-3.5">
      <PersonAvatar person={member} className="size-10" />
      <div className="min-w-0 flex-1 basis-40">
        <p className="font-bold break-words">{name}{self && <span className="font-normal text-muted-foreground"> ({t("sharing.you")})</span>}</p>
        <p className="text-sm break-words text-muted-foreground">{pending ? can(member.role as Role) : member.email}</p>
      </div>
      <div className="flex items-center gap-2 max-sm:w-full max-sm:pl-13.5">
        {member.role === "owner" && <Badge>{t("sharing.owner")}</Badge>}
        {pending && <Badge warning>{t("sharing.pending")}</Badge>}
        {member.role !== "owner" && !pending && (editable ? (
          <Select value={member.role} disabled={update.isPending} onValueChange={(role) => update.mutate({ memberId: member.id, role: role as Role })}>
            <SelectTrigger aria-label={t("sharing.role_of", { name })}><SelectValue /></SelectTrigger>
            <SelectContent>{roles.map((role) => <SelectItem key={role} value={role}>{can(role)}</SelectItem>)}</SelectContent>
          </Select>
        ) : <Badge>{can(member.role)}</Badge>)}
        {editable && <Button variant="outline" size="icon" aria-label={t("sharing.remove", { name })} onClick={() => setRemoving(true)}><X /></Button>}
      </div>
      {removing && (
        <Confirm
          title={pending ? t("sharing.cancel_title") : t("sharing.remove_title", { name })}
          action={pending ? t("sharing.cancel_button") : t("sharing.remove", { name })}
          keep={pending ? t("sharing.keep") : undefined}
          busy={remove.isPending}
          onClose={() => setRemoving(false)}
          onConfirm={() => remove.mutate(member.id, { onSuccess: () => setRemoving(false) })}
        >
          {pending ? t("sharing.cancel_text", { email: member.email }) : t("sharing.remove_text")}
        </Confirm>
      )}
    </li>
  );
}

function Badge({ warning = false, children }: { warning?: boolean; children: string }) {
  return <span className={warning ? "rounded-full bg-warning px-2.5 py-1 text-xs font-semibold text-warning-foreground" : "rounded-full bg-muted px-2.5 py-1 text-xs font-semibold text-muted-foreground"}>{children}</span>;
}

function Invite({ calendarId, onClose }: { calendarId: string; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("viewer");
  const invite = useAction(mutations.inviteMember(calendarId));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    // Written in the language of the person who invites: the closest guess for someone they know.
    invite.mutate({ email: email.trim(), role, language: i18n.language as "fr" }, {
      onSuccess: (member) => {
        if (member.emailed) toast.success(t("sharing.sent", { email: member.email }));
        else toast.warning(t("sharing.not_emailed", { email: member.email }), { duration: 12_000 });
        onClose();
      },
    });
  };
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader><DialogTitle>{t("sharing.invite")}</DialogTitle></DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-3">
          <Field label={t("sharing.email")} type="email" required maxLength={254} autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} />
          <Radios name="role" label={t("sharing.role")} value={role} onChange={setRole} options={roles.map((id) => ({ id, title: t(`sharing.${id}`), text: t(`sharing.${id}_text`) }))} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>{t("cancel")}</Button>
            <Button disabled={invite.isPending || !email.trim()}>{t("sharing.send")}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Links that open the calendar to anyone holding them. */
function Links({ calendarId }: { calendarId: string }) {
  const { t } = useTranslation();
  const { lng } = useParams();
  const format = useFormat();
  const copy = useCopy();
  const links = useQuery(queries.links(calendarId));
  const [editing, setEditing] = useState<SharedLink | "new" | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const remove = useAction(mutations.deleteLink(calendarId));
  const shared = links.data?.filter((link) => link.kind === "share");
  if (!shared) return null;
  const works = ({ expiresAt }: SharedLink) => {
    if (!expiresAt) return t("sharing.works_always");
    const end = new Date(expiresAt);
    return end < new Date() ? t("sharing.expired", { date: format.day(lastDay(expiresAt)) }) : t("sharing.works_until", { date: format.day(lastDay(expiresAt)) });
  };
  return (
    <section className="rounded-xl border bg-card p-5 shadow-xs">
      <h2 className="text-lg font-bold">{t("sharing.without_account")}</h2>
      <ul className="divide-y">
        {shared.map((link) => (
          <Line
            key={link.id}
            icon={LinkIcon}
            title={t("sharing.link")}
            text={<>
              {link.token ? (link.lastAccessedAt ? t("sharing.used_on", { date: format.day(today(new Date(link.lastAccessedAt))) }) : t("sharing.never_used")) : t("sharing.link_by")}
              <button type="button" onClick={() => setEditing(link)} className="block rounded font-semibold text-secondary-foreground underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50">{works(link)}</button>
            </>}
          >
            {/* Only its creator receives the address of a link. */}
            {link.token && <Button variant="outline" size="icon" aria-label={t("sharing.copy_link")} onClick={() => copy(`${location.origin}/${lng}/shared-token-calendar/${link.token}`, t("sharing.copied"))}><Copy /></Button>}
            <Button variant="outline" size="icon" aria-label={t("sharing.delete_link")} onClick={() => setDeleting(link.id)}><Trash2 /></Button>
          </Line>
        ))}
      </ul>
      <p className="mt-1 text-sm text-muted-foreground">{t("sharing.link_text")}</p>
      {!shared.some((link) => link.token) && <Button variant="secondary" className="mt-3 w-full" onClick={() => setEditing("new")}><Plus />{t("sharing.create_link")}</Button>}
      {editing && <LinkEnd calendarId={calendarId} link={editing} onClose={() => setEditing(null)} />}
      {deleting && (
        <Confirm title={t("sharing.delete_link_title")} action={t("sharing.delete_link")} busy={remove.isPending} onClose={() => setDeleting(null)} onConfirm={() => remove.mutate(deleting, { onSuccess: () => setDeleting(null) })}>
          {t("sharing.delete_link_text")}
        </Confirm>
      )}
    </section>
  );
}

/** A link ends at midnight where the person is: the day before is its last one. */
const lastDay = (expiresAt: string) => today(new Date(new Date(expiresAt).getTime() - 1));
const endOfDay = (day: string) => new Date(`${addDays(day, 1)}T00:00:00`).toISOString();

type End = "always" | "7" | "30" | "date";

function LinkEnd({ calendarId, link, onClose }: { calendarId: string; link: SharedLink | "new"; onClose: () => void }) {
  const { t } = useTranslation();
  const format = useFormat();
  const now = today();
  const current = link !== "new" && link.expiresAt ? lastDay(link.expiresAt) : null;
  const [end, setEnd] = useState<End>(link === "new" ? "30" : current ? "date" : "always");
  const [day, setDay] = useState(current && current >= now ? current : addDays(now, 30));
  const create = useAction(mutations.createLink(calendarId));
  const update = useAction(mutations.updateLink(calendarId));
  const until = end === "always" ? null : end === "date" ? day : addDays(now, Number(end));
  const save = () => {
    const expiresAt = until && endOfDay(until);
    if (link === "new") create.mutate({ kind: "share", expiresAt: expiresAt ?? undefined }, { onSuccess: onClose });
    else update.mutate({ linkId: link.id, expiresAt }, { onSuccess: onClose });
  };
  const inDays = (count: 7 | 30) => ({ id: String(count) as End, title: t("sharing.days", { count }), text: end === String(count) && t("sharing.until_date", { date: format.day(addDays(now, count)) }) });
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader><DialogTitle>{t("sharing.until_title")}</DialogTitle></DialogHeader>
        <Radios
          name="end" label={t("sharing.until_title")} value={end} onChange={setEnd}
          options={[{ id: "always", title: t("sharing.always") }, inDays(7), inDays(30), { id: "date", title: t("sharing.pick_date"), text: end === "date" && t("sharing.until_date", { date: format.day(day) }) }]}
        />
        {end === "date" && <DayGrid value={day} min={now} onPick={setDay} />}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>{t("cancel")}</Button>
          <Button disabled={create.isPending || update.isPending} onClick={save}>{t(link === "new" ? "sharing.create_link" : "calendar_week.save")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function LeaveButton({ calendarId, name }: { calendarId: string; name: string }) {
  const { t } = useTranslation();
  const { lng } = useParams();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const { data: session } = auth.useSession();
  const { data: members = [] } = useQuery(queries.members(calendarId));
  const leave = useAction(mutations.leaveCalendar(calendarId));
  const own = members.find((member) => member.userId === session?.user.id);
  const owner = members.find((member) => member.role === "owner");
  if (!own || !owner) return null;
  // Navigates first: this page has nothing to show once the calendar is gone.
  const confirm = () => leave.mutate(own.id, { onSuccess: () => void navigate(`/${lng}/calendars`, { replace: true }) });
  return (
    <>
      <Button variant="ghost" className="self-start text-destructive hover:text-destructive" onClick={() => setOpen(true)}><LogOut />{t("sharing.leave")}</Button>
      {open && <Confirm title={t("sharing.leave_title", { name })} action={t("sharing.leave_button")} busy={leave.isPending} onClose={() => setOpen(false)} onConfirm={confirm}>{t("sharing.leave_text", { owner: nameOf(owner) })}</Confirm>}
    </>
  );
}
