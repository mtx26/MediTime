import { Download } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import { Linking, Platform } from "react-native";
import { Button } from "../ui/Button";
import { Screen } from "../ui/Screen";
import { Message } from "../ui/states";

/** The server no longer understands this version: nothing else can be opened. */
export default function UpdateNeeded({ url }: { url: { ios: string | null; android: string | null } }) {
  const { t } = useTranslation();
  const store = Platform.OS === "android" ? url.android : url.ios;
  return (
    <Screen center>
      <Message icon={Download} title={t("app_update.title")} actions={store && <Button onPress={() => void Linking.openURL(store)}>{t("app_update.button")}</Button>}>
        {t("app_update.text")}
      </Message>
    </Screen>
  );
}
