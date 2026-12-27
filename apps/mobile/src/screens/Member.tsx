import { roles } from "@meditime/client";
import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Trash2 } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { auth, mutations, queries, useAction } from "../client";
import { Button } from "../ui/Button";
import { confirm } from "../ui/confirm";
import { Mark } from "../ui/controls";
import { Avatar, Group, Label, nameOf, Note, Row, Tag } from "../ui/Group";
import { Screen } from "../ui/Screen";
import { Skeleton, useSkeleton } from "../ui/skeleton";
import { Failure, NotFound } from "../ui/states";

/** What one person may do in the calendar, or an invitation still waiting. */
export default function Member() {
  const { calendarId, memberId } = useLocalSearchParams<{ calendarId: string; memberId: string }>();
  const { t } = useTranslation();
  const router = useRouter();
  const skeleton = useSkeleton();
  const { data: session } = auth.useSession();
  const calendar = useQuery(queries.calendar(calendarId));
  const members = useQuery(queries.members(calendarId));
  const update = useAction(mutations.updateMember(calendarId));
  const remove = useAction(mutations.removeMember(calendarId));
  const retry = () => { void calendar.refetch(); void members.refetch(); };
  const failed = [calendar, members].find((query) => query.isError && !query.data);
  if (failed) return <Screen center leave="back" tabs><Failure error={failed.error} onRetry={retry} /></Screen>;
  if (!calendar.data || !members.data) return <Skeleton><Member /></Skeleton>;

  const member = members.data.find(({ id, role }) => (skeleton ? role === "editor" : id === memberId));
  const manages = calendar.data.role === "owner" || calendar.data.role === "admin";
  if (!member || !manages || member.role === "owner" || member.userId === session?.user.id) return <Screen center leave="back" tabs><NotFound /></Screen>;

  const pending = !member.acceptedAt;
  const name = pending ? member.email : nameOf(member);
  const role = update.isPending ? update.variables.role : member.role;
  const discard = () => confirm({
    title: pending ? t("sharing.cancel_title") : t("sharing.remove_title", { name }),
    text: pending ? t("sharing.cancel_text", { email: member.email }) : t("sharing.remove_text"),
    yes: pending ? t("sharing.cancel_button") : t("sharing.remove", { name }),
    no: t(pending ? "sharing.keep" : "cancel"),
    onYes: () => remove.mutate(member.id, { onSuccess: () => router.back() }),
  });
  return (
    <Screen title={t("sharing.access")} over={calendar.data.name} leave="back" tabs onRefresh={retry}>
      <Group><Row bold height={76} title={name} text={pending ? t(`sharing.can_${member.role}`) : member.email} left={<Avatar person={member} size={48} />} right={pending && <View><Tag tone="warning">{t("sharing.pending")}</Tag></View>} /></Group>
      {!pending && <>
        <Label>{t("sharing.role_of", { name })}</Label>
        <Group>
          {roles.map((id) => <Row key={id} height={64} title={t(`sharing.${id}`)} text={t(`sharing.${id}_text`)} selected={role === id} disabled={update.isPending} right={<Mark on={role === id} />} onPress={() => { if (role !== id) update.mutate({ memberId: member.id, role: id }); }} />)}
        </Group>
      </>}
      <Button kind="danger" icon={Trash2} busy={remove.isPending} onPress={discard}>{pending ? t("sharing.cancel_button") : t("sharing.remove", { name })}</Button>
      {!pending && <Note>{t("sharing.remove_text")}</Note>}
    </Screen>
  );
}
