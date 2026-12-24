import { useTranslation } from "react-i18next";
import { auth } from "../client";
import { useColors } from "../theme";
import { Avatar, Group, nameOf, Row } from "../ui/Group";
import { Screen } from "../ui/Screen";
import { toast } from "../ui/Toasts";

export default function Settings() {
  const { t } = useTranslation();
  const colors = useColors();
  const { data } = auth.useSession();
  const signOut = async () => {
    const { error } = await auth.signOut();
    if (error) toast(t("errors.network_error"));
  };
  return (
    <Screen title={t("preferences.title")} tabs>
      <Group>{data && <Row title={nameOf(data.user)} text={data.user.email} left={<Avatar person={data.user} size={48} />} bold height={72} />}</Group>
      <Group><Row title={t("shell.sign_out")} color={colors.danger.text} height={50} onPress={() => void signOut()} /></Group>
    </Screen>
  );
}
