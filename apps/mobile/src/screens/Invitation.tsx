import { invitation as sample } from "@meditime/client/samples";
import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { TriangleAlert, Users } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import { useSignOut } from "../accounts";
import { auth, queries } from "../client";
import { Button } from "../ui/Button";
import { Screen } from "../ui/Screen";
import { Skeleton, useSkeleton } from "../ui/skeleton";
import { Failure, Message } from "../ui/states";
import { useAnswer } from "./invitations";

/** Opened from the e-mail of an invitation. */
export default function Invitation() {
  const { t } = useTranslation();
  const router = useRouter();
  const { invitation: id = "" } = useLocalSearchParams<{ invitation?: string }>();
  const { data: session } = auth.useSession();
  const invitations = useQuery(queries.invitations());
  const signOut = useSignOut();
  const skeleton = useSkeleton();
  const { accept, decline, busy } = useAnswer(id);
  const leave = () => router.replace("/calendars");
  const invitation = skeleton ? sample : invitations.data?.find((i) => i.id === id);
  if (invitations.isPending) return <Skeleton><Invitation /></Skeleton>;
  return (
    <Screen center leave="close" onLeave={leave}>
      {invitation ? (
        <Message icon={Users} title={t("invitation.title", { name: invitation.invitedBy || t("calendar_list.someone") })} actions={<>
          <Button busy={busy} onPress={() => accept(() => router.replace(`/calendar/${invitation.calendarId}`))}>{t("calendar_list.accept")}</Button>
          <Button kind="glass" disabled={busy} onPress={() => decline(leave)}>{t("calendar_list.decline")}</Button>
        </>}>
          {t(invitation.role === "viewer" ? "invitation.view" : "invitation.edit", { calendar: invitation.calendarName })}
        </Message>
      ) : invitations.data ? (
        <Message icon={TriangleAlert} tone="warning" title={t("invitation.gone_title")} actions={<>
          {/* The invitations waiting for the other account are on its list of calendars. */}
          <Button onPress={() => void signOut()}>{t("invitation.switch")}</Button>
          <Button kind="glass" onPress={leave}>{t("invitation.see_calendars")}</Button>
        </>}>
          {t("invitation.gone_text", { email: session?.user.email })}
        </Message>
      ) : invitations.isError ? <Failure error={invitations.error} onRetry={() => void invitations.refetch()} /> : null}
    </Screen>
  );
}
