import { useQuery } from "@tanstack/react-query";
import { TriangleAlert, Users } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { auth, queries } from "@/lib/client";
import { invitation as sample } from "@meditime/client/samples";
import { useSignOut } from "@/shell/Shell";
import { Failure, Notice, Skeleton, useSkeleton } from "@/shell/states";
import { useAnswer } from "./invitations";

/** Opened from the e-mail of an invitation. */
export default function Invitation() {
  const { t } = useTranslation();
  const { lng } = useParams();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const id = params.get("invitation") ?? "";
  const { data: session } = auth.useSession();
  const invitations = useQuery(queries.invitations());
  const { accept, decline, busy } = useAnswer(id);
  const signOut = useSignOut();
  const skeleton = useSkeleton();
  if (invitations.isError && !invitations.data) return <Failure error={invitations.error} onRetry={() => void invitations.refetch()} />;
  if (!invitations.data) return <Skeleton><Invitation /></Skeleton>;

  // The skeleton is the one of the usual case: an invitation still waiting.
  const invitation = skeleton ? sample : invitations.data.find((i) => i.id === id);
  const calendars = `/${lng}/calendars`;
  if (!invitation) return (
    <Notice icon={TriangleAlert} tone="warning" title={t("invitation.gone_title")} actions={<>
      <Button variant="outline" asChild><Link to={calendars}>{t("invitation.see_calendars")}</Link></Button>
      {/* Signing in again leads back here: the address of this page is kept. */}
      <Button onClick={() => void signOut()}>{t("invitation.switch")}</Button>
    </>}>
      {t("invitation.gone_text", { email: session?.user.email })}
    </Notice>
  );
  return (
    <Notice
      icon={Users}
      title={t("invitation.title", { name: invitation.invitedBy || t("calendar_list.someone") })}
      actions={<>
        <Button size="lg" variant="outline" disabled={busy} onClick={() => decline(() => void navigate(calendars, { replace: true }))}>{t("calendar_list.decline")}</Button>
        <Button size="lg" disabled={busy} onClick={() => accept(() => void navigate(`/${lng}/calendar/${invitation.calendarId}`, { replace: true }))}>{t("calendar_list.accept")}</Button>
      </>}
    >
      {t(invitation.role === "viewer" ? "invitation.view" : "invitation.edit", { calendar: invitation.calendarName })}
    </Notice>
  );
}
