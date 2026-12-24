import { today } from "@meditime/client";
import { useQuery } from "@tanstack/react-query";
import { Trash2 } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import { mutations, queries, useAction } from "../client";
import { useFormat } from "../i18n";
import { Button } from "../ui/Button";
import { Group, Row } from "../ui/Group";
import { Screen } from "../ui/Screen";
import { Failure, Loading, Message } from "../ui/states";
import { Text } from "../ui/Text";

export default function DeletedCalendars() {
  const { t } = useTranslation();
  const format = useFormat();
  const { data, isError, error, refetch } = useQuery(queries.calendars({ trash: true }));
  const restore = useAction(mutations.restoreCalendar());
  return (
    <Screen title={t("calendar_list.deleted")} leave="back" tabs center={data ? data.length === 0 : isError}>
      {data?.length === 0 && <Message icon={Trash2} tone="neutral" title={t("calendar_list.deleted_none")} />}
      {!!data?.length && <>
        <Text size={16} muted style={{ marginHorizontal: 6 }}>{t("calendar_list.deleted_text")}</Text>
        <Group>
          {data.map(({ id, name, deletedAt }) => (
            <Row key={id} title={name} text={t("calendar_list.deleted_on", { date: format.day(today(new Date(deletedAt!))) })} right={<Button kind="soft" small disabled={restore.isPending} label={`${t("calendar_list.restore")} : ${name}`} style={{ alignSelf: "center" }} onPress={() => restore.mutate(id)}>{t("calendar_list.restore")}</Button>} />
          ))}
        </Group>
      </>}
      {!data && (isError ? <Failure error={error} onRetry={() => void refetch()} /> : <Loading cards={1} />)}
    </Screen>
  );
}
