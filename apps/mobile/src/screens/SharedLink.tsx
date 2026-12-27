import { addDays, expiryOf, lastDayOf, linkDays, type LinkEnd, linkEndOf, sharedCalendarUrl, today } from "@meditime/client";
import { link as sample } from "@meditime/client/samples";
import { useQuery } from "@tanstack/react-query";
import Constants from "expo-constants";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Copy, Trash2 } from "lucide-react-native";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { mutations, queries, useAction } from "../client";
import { useCopy } from "../copy";
import { useFormat } from "../i18n";
import { Button } from "../ui/Button";
import { confirm } from "../ui/confirm";
import { Mark } from "../ui/controls";
import { MonthGrid } from "../ui/Days";
import { Group, Label, Note, Row, Value } from "../ui/Group";
import { Screen } from "../ui/Screen";
import { Sheet } from "../ui/Sheet";
import { Skeleton, useSkeleton } from "../ui/skeleton";
import { Failure, NotFound } from "../ui/states";

/** Copies the address where anyone sees the calendar without an account: a page of the web client. */
export function useCopyLink() {
  const { i18n } = useTranslation();
  const copy = useCopy();
  return (token: string) => copy(sharedCalendarUrl((Constants.expoConfig?.extra as { webUrl: string }).webUrl, i18n.language, token));
}

/** Until when a link works, in words. */
export function useLinkEnd() {
  const { t } = useTranslation();
  const format = useFormat();
  return (expiresAt: string | null) => (!expiresAt ? t("sharing.works_always") : t(new Date(expiresAt) < new Date() ? "sharing.expired" : "sharing.works_until", { date: format.day(lastDayOf(expiresAt)) }));
}

/** How long a link works. A new one is created once this is chosen; an existing one changes at once. */
export default function SharedLink() {
  const { calendarId, linkId } = useLocalSearchParams<{ calendarId: string; linkId?: string }>();
  const { t } = useTranslation();
  const format = useFormat();
  const router = useRouter();
  const skeleton = useSkeleton();
  const copy = useCopyLink();
  const works = useLinkEnd();
  const now = today();
  const [chosen, setChosen] = useState<string | null>(() => expiryOf(addDays(now, 30)));
  const [picking, setPicking] = useState(false);
  const calendar = useQuery(queries.calendar(calendarId));
  const links = useQuery(queries.links(calendarId));
  const create = useAction(mutations.createLink(calendarId));
  const update = useAction(mutations.updateLink(calendarId));
  const remove = useAction(mutations.deleteLink(calendarId));
  const retry = () => { void calendar.refetch(); void links.refetch(); };
  const failed = [calendar, links].find((query) => query.isError && !query.data);
  if (failed) return <Screen center leave="back" tabs><Failure error={failed.error} onRetry={retry} /></Screen>;
  if (!calendar.data || !links.data) return <Skeleton><SharedLink /></Skeleton>;

  const link = !linkId ? null : skeleton ? sample : links.data.find(({ id }) => id === linkId);
  // Deleted meanwhile, here or by someone else.
  if (link === undefined) return <Screen center leave="back" tabs><NotFound /></Screen>;

  // While it is being saved, the choice already shows.
  const expiresAt = !link ? chosen : update.isPending ? update.variables.expiresAt ?? null : link.expiresAt;
  const end = linkEndOf(expiresAt);
  const last = expiresAt ? lastDayOf(expiresAt) : null;
  const choose = (next: string | null) => { if (link) update.mutate({ linkId: link.id, expiresAt: next }); else setChosen(next); };
  const option = (id: LinkEnd, title: string, next: string | null) => (
    <Row key={id} title={title} text={end === id && last ? t("sharing.until_date", { date: format.day(last) }) : undefined} selected={end === id} disabled={update.isPending} right={<Mark on={end === id} />} onPress={() => choose(next)} />
  );
  const save = () => create.mutate({ kind: "share", expiresAt: chosen ?? undefined }, { onSuccess: ({ id }) => router.setParams({ linkId: id }) });
  const discard = () => confirm({
    title: t("sharing.delete_link_title"), text: t("sharing.delete_link_text"), yes: t("sharing.delete_link"), no: t("cancel"),
    onYes: () => remove.mutate(link!.id, { onSuccess: () => router.back() }),
  });
  return (
    <Screen title={t("sharing.link")} over={calendar.data.name} leave="back" tabs>
      {link && (
        <Group>
          <Row height={68} title={t("sharing.link")} text={link.token ? works(link.expiresAt) : t("sharing.link_by")} right={link.token && <Button kind="soft" small icon={Copy} label={t("sharing.copy_link")} style={{ alignSelf: "center" }} onPress={() => copy(link.token!)}>{t("sharing.copy")}</Button>} />
        </Group>
      )}
      <Label>{t("sharing.until_title")}</Label>
      <Group>
        {option("always", t("sharing.always"), null)}
        {linkDays.map((count) => option(String(count) as LinkEnd, t("sharing.days", { count }), expiryOf(addDays(now, count))))}
        <Row title={t("sharing.pick_date")} text={end === "date" && last ? t("sharing.until_date", { date: format.day(last) }) : undefined} selected={end === "date"} disabled={update.isPending} right={end === "date" ? <Mark on /> : <Value />} onPress={() => setPicking(true)} />
      </Group>
      <Sheet title={t("sharing.pick_date")} visible={picking} onClose={() => setPicking(false)}>
        <MonthGrid value={last && last >= now ? last : now} min={now} onPick={(day) => { choose(expiryOf(day)); setPicking(false); }} />
      </Sheet>
      {link
        ? <Button kind="danger" icon={Trash2} busy={remove.isPending} onPress={discard}>{t("sharing.delete_link")}</Button>
        : <Button busy={create.isPending} onPress={save}>{t("sharing.create_link")}</Button>}
      <Note>{t("sharing.link_text")}</Note>
    </Screen>
  );
}
