import { today } from "@meditime/client";
import { useQuery } from "@tanstack/react-query";
import { type Href, useLocalSearchParams, useRouter } from "expo-router";
import { Copy, Link as LinkIcon, LogOut, Plus } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { auth, queries } from "../client";
import { useFormat } from "../i18n";
import { useColors } from "../theme";
import { Button, IconButton } from "../ui/Button";
import { Avatar, Group, Label, nameOf, Note, Row, Tag, Tile, Value } from "../ui/Group";
import { Screen } from "../ui/Screen";
import { Skeleton } from "../ui/skeleton";
import { Failure } from "../ui/states";
import { Columns } from "../ui/wide";
import { useLeaveCalendar } from "./CalendarActions";
import { useCopyLink, useLinkEnd } from "./SharedLink";

export default function Sharing() {
  const { calendarId } = useLocalSearchParams<{ calendarId: string }>();
  const { t } = useTranslation();
  const colors = useColors();
  const router = useRouter();
  const { data: session } = auth.useSession();
  const calendar = useQuery(queries.calendar(calendarId));
  const members = useQuery(queries.members(calendarId));
  const retry = () => { void calendar.refetch(); void members.refetch(); };
  const failed = [calendar, members].find((query) => query.isError && !query.data);
  if (failed) return <Screen center leave="back" tabs><Failure error={failed.error} onRetry={retry} /></Screen>;
  if (!calendar.data || !members.data) return <Skeleton><Sharing /></Skeleton>;

  const { role } = calendar.data;
  const manages = role === "owner" || role === "admin";
  const people = (
    <>
      <Label>{t("sharing.members")}</Label>
      <Group>
        {members.data.map((member) => {
          const pending = !member.acceptedAt;
          const self = member.userId !== null && member.userId === session?.user.id;
          const can = t(member.role === "owner" ? "sharing.owner" : `sharing.can_${member.role}`);
          // Leaving has its own button, and nobody lowers their own role by accident.
          const open = manages && member.role !== "owner" && !self;
          return (
            <Row
              key={member.id}
              height={64}
              title={`${pending ? member.email : nameOf(member)}${self ? ` (${t("sharing.you")})` : ""}`}
              text={pending || member.role === "owner" || !open ? can : member.email}
              left={<Avatar person={member} />}
              right={pending ? <View><Tag tone="warning">{t("sharing.pending")}</Tag></View> : open && <Value>{can}</Value>}
              onPress={open ? () => router.push(`/calendar/${calendarId}/member?memberId=${member.id}` as Href) : undefined}
            />
          );
        })}
        {manages && <Row bold height={64} color={colors.primary} title={t("sharing.invite")} left={<Tile icon={Plus} />} onPress={() => router.push({ pathname: "/invite", params: { calendarId } })} />}
      </Group>
    </>
  );
  return (
    <Screen wide={manages} title={t("sharing.title")} over={calendar.data.name} leave="back" tabs onRefresh={retry}>
      {manages ? <Columns>{people}<Links calendarId={calendarId} /></Columns> : people}
      <Leave calendar={calendar.data} />
    </Screen>
  );
}

/** Links that open the calendar to anyone holding them. */
function Links({ calendarId }: { calendarId: string }) {
  const { t } = useTranslation();
  const format = useFormat();
  const router = useRouter();
  const copy = useCopyLink();
  const works = useLinkEnd();
  const links = useQuery(queries.links(calendarId));
  const shared = links.data?.filter((link) => link.kind === "share");
  if (!shared) return links.isError ? null : <Skeleton part><Links calendarId={calendarId} /></Skeleton>;
  const open = (linkId?: string) => router.push(`/calendar/${calendarId}/link${linkId ? `?linkId=${linkId}` : ""}` as Href);
  return (
    <>
      <Label>{t("sharing.without_account")}</Label>
      <Group>
        {shared.map((link) => (
          <Row
            key={link.id}
            height={68}
            title={t("sharing.link")}
            text={`${!link.token ? t("sharing.link_by") : link.lastAccessedAt ? t("sharing.used_on", { date: format.day(today(new Date(link.lastAccessedAt))) }) : t("sharing.never_used")}\n${works(link.expiresAt)}`}
            left={<Tile icon={LinkIcon} />}
            // Only its creator receives the address of a link.
            right={link.token ? <IconButton plain icon={Copy} label={t("sharing.copy_link")} onPress={() => copy(link.token!)} /> : <Value />}
            onPress={() => open(link.id)}
          />
        ))}
        {!shared.some((link) => link.token) && <Row bold height={64} title={t("sharing.create_link")} left={<Tile icon={Plus} />} right={<Value />} onPress={() => open()} />}
      </Group>
      <Note>{t("sharing.link_text")}</Note>
    </>
  );
}

function Leave({ calendar }: { calendar: { id: string; name: string; role: string } }) {
  const { t } = useTranslation();
  const leave = useLeaveCalendar(calendar);
  return leave && <Button kind="danger" icon={LogOut} onPress={leave}>{t("sharing.leave")}</Button>;
}
