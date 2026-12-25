import { type Medicine, today } from "@meditime/client";
import { useQuery } from "@tanstack/react-query";
import { type Href, useLocalSearchParams, useRouter } from "expo-router";
import { Camera, ChevronRight, Pill, Plus, ScanLine, ShoppingBag, Trash2 } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, View } from "react-native";
import { hooks, queries } from "../client";
import { useFormat } from "../i18n";
import { isIos, useColors } from "../theme";
import { Button } from "../ui/Button";
import { StockBar } from "../ui/controls";
import { Group, Row, Tile, Value } from "../ui/Group";
import { Screen } from "../ui/Screen";
import { Failure, Loading, Message } from "../ui/states";
import { Text } from "../ui/Text";
import { IntakeSummary } from "./IntakeSummary";
import { useRefill } from "./stock";

export default function Medicines() {
  const { calendarId } = useLocalSearchParams<{ calendarId: string }>();
  const { t } = useTranslation();
  const router = useRouter();
  const calendar = useQuery(queries.calendar(calendarId));
  const medicines = useQuery(queries.medicines(calendarId));
  const canEdit = !!calendar.data && calendar.data.role !== "viewer";
  const byPillbox = calendar.data?.stockDecrement === "pillbox";
  const history = useQuery({ ...queries.pillboxHistory(calendarId), enabled: byPillbox });
  // A pillbox was filled: what is missing are boxes left empty.
  const filled = byPillbox && !!history.data?.length;
  const deleted = useQuery({ ...queries.medicines(calendarId, { trash: true }), enabled: canEdit });
  const coverage = hooks.useCoverage(calendar.data);
  const low = hooks.useLowStock(calendar.data).length;
  const { refill, busy } = useRefill(calendarId);

  const retry = () => { void calendar.refetch(); void medicines.refetch(); };
  const failed = [calendar, medicines].find((query) => query.isError && !query.data);
  if (failed) return <Screen center leave="back" tabs><Failure error={failed.error} onRetry={retry} /></Screen>;
  const edit = (params: { medicineId?: string; scan?: string } = {}) => router.push({ pathname: "/medicine", params: { calendarId, ...params } });
  const list = medicines.data;
  const empty = !!calendar.data && list?.length === 0;
  const trash = !!deleted.data?.length && (
    <Group>
      <Row title={t("medicine_list.deleted")} left={<Tile icon={Trash2} tone="neutral" />} right={<Value>{deleted.data.length}</Value>} onPress={() => router.push(`/calendar/${calendarId}/deleted-boxes` as Href)} />
    </Group>
  );
  return (
    <Screen title={t("medicine_list.title")} over={calendar.data?.name ?? " "} leave="back" tabs onRefresh={retry} action={canEdit && !empty ? { icon: Plus, label: t("medicine_list.add"), onPress: () => edit() } : undefined}>
      {!list || !calendar.data ? <Loading /> : empty ? (
        <>
          <View style={styles.empty}>
            <Message
              icon={Pill}
              title={t("medicine_list.empty_title")}
              actions={canEdit && <>
                <Button icon={Camera} onPress={() => router.push(`/calendar/${calendarId}/prescription` as Href)}>{t("prescription.import")}</Button>
                <Button kind="soft" icon={ScanLine} onPress={() => edit({ scan: "1" })}>{t("scan.title")}</Button>
                <Button kind="text" onPress={() => edit()}>{t("prescription.by_hand")}</Button>
              </>}
            >
              {canEdit && t("prescription.start")}
            </Message>
          </View>
          {trash}
        </>
      ) : (
        <>
          {low > 0 && <Group><Row title={t("shopping.title")} left={<Tile icon={ShoppingBag} tone="warning" />} right={<Value>{low}</Value>} onPress={() => router.push(`/calendar/${calendarId}/stock-alerts` as Href)} /></Group>}
          <Group>
            {list.map((medicine) => <Line key={medicine.id} medicine={medicine} until={coverage?.(medicine) ?? null} busy={busy} onRefill={canEdit ? () => refill(medicine) : undefined} onComplete={canEdit && filled && medicine.stock < 0 ? () => router.push(`/calendar/${calendarId}/pillbox?medicine=${medicine.id}`) : undefined} onOpen={canEdit ? () => edit({ medicineId: medicine.id }) : undefined} />)}
          </Group>
          {canEdit && <Button kind="soft" icon={Camera} onPress={() => router.push(`/calendar/${calendarId}/prescription` as Href)}>{t("prescription.import")}</Button>}
          {trash}
        </>
      )}
    </Screen>
  );
}

function Line({ medicine, until, busy, onRefill, onComplete, onOpen }: { medicine: Medicine; until: string | null; busy: boolean; onRefill?: () => void; onComplete?: () => void; onOpen?: () => void }) {
  const { t } = useTranslation();
  const format = useFormat();
  const colors = useColors();
  const tracked = medicine.boxCapacity > 0;
  const low = tracked && medicine.stock <= medicine.stockAlertThreshold && until !== null;
  const stock = medicine.stock < 0
    ? t("medicine_list.missing", { count: Math.ceil(-medicine.stock), tablets: format.tablets(-medicine.stock) })
    : t("medicine_list.tablets", { count: Math.ceil(medicine.stock), tablets: format.tablets(medicine.stock) });
  return (
    <View style={styles.line}>
      <Pressable accessibilityRole={onOpen && "button"} disabled={!onOpen} onPress={onOpen} style={({ pressed }) => [styles.medicine, pressed && { opacity: 0.55 }]}>
        <View style={styles.head}>
          <Text weight="strong" style={styles.name}>{medicine.name}{medicine.doseMg !== null && <Text size={14} muted style={styles.dose}>{`  ${format.dose(medicine.doseMg)}`}</Text>}</Text>
          {onOpen && <ChevronRight size={18} color={colors.muted} strokeWidth={2.2} />}
        </View>
        <IntakeSummary schedules={medicine.schedules} />
        {tracked && <StockBar share={medicine.stock / medicine.boxCapacity} low={low} />}
        <Text size={14} color={medicine.stock < 0 && tracked ? colors.danger.text : low ? colors.warning.text : colors.muted}>
          {!tracked ? t("medicine_list.untracked") : until && until >= today() ? t("medicine_list.stock_until", { stock, date: format.day(until) }) : stock}
        </Text>
      </Pressable>
      {low && onRefill && (onComplete
        ? <Button kind="soft" small label={`${t("pillbox.complete")} : ${medicine.name}`} onPress={onComplete}>{t("pillbox.complete")}</Button>
        : <Button kind="soft" small disabled={busy} label={`${t("medicine_list.refill")} : ${medicine.name}`} onPress={onRefill}>{t("medicine_list.refill")}</Button>)}
    </View>
  );
}

const styles = StyleSheet.create({
  line: { paddingHorizontal: 16, paddingVertical: 12, gap: 10 },
  medicine: { gap: 6 },
  head: { flexDirection: "row", alignItems: "center", gap: 8 },
  name: { flex: 1 },
  dose: { fontWeight: "400" },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", gap: 14, paddingHorizontal: isIos ? 12 : 8, paddingVertical: 24 },
});
