import { type Href, useRouter } from "expo-router";
import { Camera, Pill, ScanLine } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import { Button } from "../ui/Button";
import { Message } from "../ui/states";

/** A calendar without any medicine: the three ways to add the first ones, for those who may. */
export function NoMedicines({ calendarId, canEdit }: { calendarId: string; canEdit: boolean }) {
  const { t } = useTranslation();
  const router = useRouter();
  const add = (params: { scan?: string } = {}) => router.push({ pathname: "/medicine", params: { calendarId, ...params } });
  return (
    <Message
      icon={Pill}
      title={t("medicine_list.empty_title")}
      actions={canEdit && <>
        <Button icon={Camera} onPress={() => router.push(`/calendar/${calendarId}/prescription` as Href)}>{t("prescription.import")}</Button>
        <Button kind="soft" icon={ScanLine} onPress={() => add({ scan: "1" })}>{t("scan.title")}</Button>
        <Button kind="text" onPress={() => add()}>{t("prescription.by_hand")}</Button>
      </>}
    >
      {canEdit && t("prescription.start")}
    </Message>
  );
}
