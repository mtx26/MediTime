import { useRouter } from "expo-router";
import { SearchX } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import { Button } from "../src/ui/Button";
import { Screen } from "../src/ui/Screen";
import { Message } from "../src/ui/states";

export default function NotFound() {
  const { t } = useTranslation();
  const router = useRouter();
  return (
    <Screen center>
      <Message icon={SearchX} tone="neutral" title={t("states.not_found_title")} actions={<Button onPress={() => router.replace("/calendars")}>{t("states.back_to_calendars")}</Button>}>
        {t("states.not_found_text")}
      </Message>
    </Screen>
  );
}
