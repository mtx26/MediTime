import Constants from "expo-constants";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { contactAddress, writeToUs } from "../contact";
import { Group, Label, Note, Row, Value } from "../ui/Group";
import { Screen } from "../ui/Screen";
import { useRestartTour } from "../ui/Tour";

export default function Help() {
  const { t } = useTranslation();
  const router = useRouter();
  const restartTour = useRestartTour();
  return (
    <Screen title={t("preferences.help")} over={t("preferences.title")} leave="back" tabs>
      <Group>
        <Row title={t("visit.again")} right={<Value />} height={54} onPress={() => void restartTour().then(() => router.navigate("/calendars"))} />
        <Row title={t("preferences.write_us")} text={contactAddress} right={<Value />} height={54} onPress={writeToUs} />
      </Group>
      <Note>{t("preferences.delete_account")}</Note>
      <Label>{t("preferences.texts")}</Label>
      <Group>
        <Row title={t("privacy.label")} right={<Value />} height={54} onPress={() => router.push("/settings/privacy")} />
        <Row title={t("terms.label")} right={<Value />} height={54} onPress={() => router.push("/settings/terms")} />
      </Group>
      <Note>{t("preferences.version", { version: Constants.expoConfig?.version })}</Note>
    </Screen>
  );
}
