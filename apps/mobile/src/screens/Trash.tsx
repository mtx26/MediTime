import type { UseQueryResult } from "@tanstack/react-query";
import { today } from "@meditime/client";
import { Trash2 } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import { useFormat } from "../i18n";
import { Button } from "../ui/Button";
import { Group, Row } from "../ui/Group";
import { Screen } from "../ui/Screen";
import { Failure, Loading, Message } from "../ui/states";
import { Text } from "../ui/Text";

type Deleted = { id: string; name: string; deletedAt: string | null };

/** What was deleted less than 30 days ago, to get back. */
export function Trash({ title, over, none, query, busy, onRestore }: { title: string; over?: string; none: string; query: UseQueryResult<Deleted[]>; busy: boolean; onRestore: (id: string) => void }) {
  const { t } = useTranslation();
  const format = useFormat();
  const { data, isError, error, refetch } = query;
  return (
    <Screen title={title} over={over} leave="back" tabs center={data ? data.length === 0 : isError}>
      {data?.length === 0 && <Message icon={Trash2} tone="neutral" title={none} />}
      {!!data?.length && <>
        <Text size={16} muted style={{ marginHorizontal: 6 }}>{t("calendar_list.deleted_text")}</Text>
        <Group>
          {data.map(({ id, name, deletedAt }) => (
            <Row key={id} title={name} text={t("calendar_list.deleted_on", { date: format.day(today(new Date(deletedAt!))) })} right={<Button kind="soft" small disabled={busy} label={`${t("calendar_list.restore")} : ${name}`} style={{ alignSelf: "center" }} onPress={() => onRestore(id)}>{t("calendar_list.restore")}</Button>} />
          ))}
        </Group>
      </>}
      {!data && (isError ? <Failure error={error} onRetry={() => void refetch()} /> : <Loading cards={1} />)}
    </Screen>
  );
}
