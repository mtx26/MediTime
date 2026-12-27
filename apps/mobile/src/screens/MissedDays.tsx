import { addDays, today } from "@meditime/client";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { mutations, queries, useAction } from "../client";
import { useFormat } from "../i18n";
import { shape, useColors } from "../theme";
import { Button } from "../ui/Button";
import { Mark } from "../ui/controls";
import { DayRow } from "../ui/Days";
import { Group, Label, Row } from "../ui/Group";
import { Screen } from "../ui/Screen";
import { Skeleton } from "../ui/skeleton";
import { Failure } from "../ui/states";
import { Text } from "../ui/Text";
import { toast } from "../ui/Toasts";

/** The API looks at three months at most. */
const longest = 91;

/** A medicine not taken for several days: pharmacy out of stock, hospital… */
export default function MissedDays() {
  const { calendarId } = useLocalSearchParams<{ calendarId: string }>();
  const { t } = useTranslation();
  const format = useFormat();
  const colors = useColors();
  const router = useRouter();
  const now = today();
  const [medicineId, setMedicineId] = useState<string | null>(null);
  const [from, setFrom] = useState(addDays(now, -1));
  const [to, setTo] = useState(addDays(now, -1));
  const calendar = useQuery(queries.calendar(calendarId));
  const medicines = useQuery(queries.medicines(calendarId));
  const preview = useQuery({ ...queries.missedIntakesPreview(calendarId, { medicineId: medicineId ?? "", from, to }), enabled: !!medicineId, placeholderData: keepPreviousData });
  const record = useAction(mutations.recordMissedIntakes(calendarId));
  if (medicines.isError && !medicines.data) return <Screen center leave="back" tabs><Failure error={medicines.error} onRetry={() => void medicines.refetch()} /></Screen>;

  if (!medicines.data) return <Skeleton><MissedDays /></Skeleton>;

  const tracked = medicines.data.filter((m) => m.boxCapacity > 0 && m.schedules.length > 0);
  const back = preview.isPlaceholderData ? undefined : preview.data;
  const form = medicines.data.find((m) => m.id === medicineId)?.form ?? "tablet";
  const number = (value: number) => (value < 0 ? `−${format.amount(-value, form)}` : format.amount(value, form));
  // The two dates stay in order, and within what can be asked.
  const changeFrom = (day: string) => { setFrom(day); setTo(to < day ? day : to > addDays(day, longest) ? addDays(day, longest) : to); };
  const changeTo = (day: string) => { setTo(day); setFrom(from > day ? day : from < addDays(day, -longest) ? addDays(day, -longest) : from); };
  const submit = () => medicineId && void record.mutateAsync({ medicineId, from, to }).then(({ tablets }) => {
    toast(t("missed.done", { quantity: format.quantity(tablets, form) }));
    router.dismissTo(`/calendar/${calendarId}`);
  }, () => undefined);
  return (
    <Screen title={t("missed.several")} over={calendar.data?.name ?? " "} leave="back" tabs>
      <Text size={16} muted style={{ marginHorizontal: 6 }}>{t("missed.why")}</Text>
      {tracked.length === 0 ? <Text size={16}>{t("shopping.empty_text")}</Text> : <>
        <Label>{t("missed.which")}</Label>
        <Group>
          {tracked.map((m) => <Row key={m.id} title={m.name} text={format.dose(m.doseMg)} selected={m.id === medicineId} right={<Mark on={m.id === medicineId} />} onPress={() => setMedicineId(m.id)} />)}
        </Group>
        <Label>{t("intake_add.which_days")}</Label>
        <Group>
          <DayRow label={t("missed.from")} value={from} max={now} onChange={changeFrom} />
          <DayRow label={t("missed.to")} value={to} max={now} onChange={changeTo} />
        </Group>
        {back && (
          <View accessibilityLiveRegion="polite" style={{ padding: 16, borderRadius: shape.radius, backgroundColor: back.tablets > 0 ? colors.good.background : colors.soft.background }}>
            {back.tablets > 0 ? <>
              <Text size={16} color={colors.good.text}>{t("missed.intakes", { count: back.intakes.length })}</Text>
              <Text size={16} weight="strong" color={colors.good.text}>{t("missed.stock_goes", { before: number(back.stock), after: number(Math.round((back.stock + back.tablets) * 100) / 100) })}</Text>
            </> : <Text size={16}>{t("missed.nothing_back")}</Text>}
          </View>
        )}
        <Button busy={record.isPending} disabled={!back?.tablets} onPress={submit}>
          {back?.tablets ? t("missed.submit", { quantity: format.quantity(back.tablets, form) }) : t("missed.submit_empty")}
        </Button>
      </>}
    </Screen>
  );
}
