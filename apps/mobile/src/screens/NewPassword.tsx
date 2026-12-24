import { useLocalSearchParams, useRouter } from "expo-router";
import { Clock } from "lucide-react-native";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { auth } from "../client";
import { useColors } from "../theme";
import { Button } from "../ui/Button";
import { Field, Fields } from "../ui/Field";
import { Note } from "../ui/Group";
import { Screen } from "../ui/Screen";
import { Message } from "../ui/states";
import { Text } from "../ui/Text";

/** Opened from the reset e-mail, with a token that works once and for a limited time. */
export default function NewPassword() {
  const { t } = useTranslation();
  const colors = useColors();
  const router = useRouter();
  const { token } = useLocalSearchParams<{ token?: string }>();
  const [password, setPassword] = useState("");
  const [state, setState] = useState<"ready" | "busy" | "offline" | "refused">("ready");
  const leave = () => router.replace("/login");

  const save = async () => {
    setState("busy");
    const error = await auth.resetPassword({ newPassword: password, token }).then((r) => r.error, () => ({ status: 0 }));
    if (!error) return router.replace("/login?reset=1");
    setState(error.status === 400 ? "refused" : "offline");
  };

  if (!token || state === "refused") {
    return (
      <Screen center leave="close" onLeave={leave}>
        <Message icon={Clock} tone="warning" title={t("new_password.expired_title")} actions={<Button onPress={leave}>{t("sign_in.submit")}</Button>}>{t("new_password.expired_text")}</Message>
      </Screen>
    );
  }
  return (
    <Screen title={t("new_password.title")} leave="close" onLeave={leave}>
      <Fields>
        <Field label={t("sign_in.password")} secureTextEntry autoComplete="new-password" textContentType="newPassword" autoFocus maxLength={128} value={password} onChangeText={setPassword} />
      </Fields>
      <Note>{t("new_password.rule")}</Note>
      {state === "offline" && <Text accessibilityRole="alert" size={15} color={colors.danger.text}>{t("errors.network_error")}</Text>}
      <Button busy={state === "busy"} disabled={password.length < 8} onPress={() => void save()}>{t("new_password.save")}</Button>
    </Screen>
  );
}
