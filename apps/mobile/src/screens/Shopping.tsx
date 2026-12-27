import { today } from "@meditime/client";
import { useQuery } from "@tanstack/react-query";
import * as Linking from "expo-linking";
import { useLocalSearchParams } from "expo-router";
import { Check, MessageSquare } from "lucide-react-native";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { hooks, queries } from "../client";
import { useCopy } from "../copy";
import { useFormat } from "../i18n";
import { Button } from "../ui/Button";
import { Tick } from "../ui/controls";
import { Card, Group, Label, Note, Row } from "../ui/Group";
import { Screen } from "../ui/Screen";
import { Skeleton, useSkeleton } from "../ui/skeleton";
import { Failure, Message } from "../ui/states";
import { Text } from "../ui/Text";

/** What to buy again, as a message to send to whoever goes to the pharmacy. */
export default function Shopping() {
  const { calendarId } = useLocalSearchParams<{ calendarId: string }>();
  const { t } = useTranslation();
  const format = useFormat();
  const copy = useCopy();
  const calendar = useQuery(queries.calendar(calendarId));
  const medicines = useQuery(queries.medicines(calendarId));
  const stock = hooks.useStock(calendar.data);
  const skeleton = useSkeleton();
  // Only what the person changed: the low ones are ticked to begin with.
  const [ticked, setTicked] = useState<Record<string, boolean>>({});

  const retry = () => { void calendar.refetch(); void medicines.refetch(); };
  const failed = [calendar, medicines].find((query) => query.isError && !query.data);
  if (failed) return <Screen center leave="back" tabs><Failure error={failed.error} onRetry={retry} /></Screen>;
  const title = t("shopping.title");
  if (!calendar.data || !stock) return <Skeleton><Shopping /></Skeleton>;
  if (stock.length === 0) return <Screen center leave="back" tabs><Message icon={Check} tone="good" title={t("shopping.empty_title")}>{t("shopping.empty_text")}</Message></Screen>;

  const on = (medicine: { id: string; low: boolean }) => ticked[medicine.id] ?? (skeleton || medicine.low);
  const chosen = stock.filter(on);
  const message = format.shoppingMessage(calendar.data.name, chosen);
  // The person chooses who receives it. Without a messaging application, the text is at least copied.
  const send = () => void Linking.openURL(`sms:?&body=${encodeURIComponent(message)}`).catch(() => copy(message, t("shopping.copied")));
  return (
    <Screen title={title} over={calendar.data.name} leave="back" tabs onRefresh={retry}>
      <Group>
        {stock.map((medicine) => (
          <Row
            key={medicine.id} role="checkbox" checked={on(medicine)} height={62} left={<Tick on={on(medicine)} />}
            title={format.medicine(medicine)} text={medicine.until < today() ? format.shortage(medicine.stock, medicine.form) : t("shopping.enough_until", { date: format.day(medicine.until) })}
            onPress={() => setTicked({ ...ticked, [medicine.id]: !on(medicine) })}
          />
        ))}
      </Group>
      <Label>{t("shopping.your_message")}</Label>
      {chosen.length === 0 ? <Text size={16} muted style={{ marginHorizontal: 6 }}>{t("shopping.nothing_chosen")}</Text> : (
        <>
          <Card><Text size={16} selectable>{message}</Text></Card>
          <Button icon={MessageSquare} onPress={send}>{t("shopping.sms")}</Button>
          <Note>{t("shopping.sms_text")}</Note>
          <Button kind="text" onPress={() => copy(message, t("shopping.copied"))}>{t("shopping.copy")}</Button>
        </>
      )}
    </Screen>
  );
}
