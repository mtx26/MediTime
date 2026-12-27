import * as Linking from "expo-linking";
import { useRouter } from "expo-router";
import { Clock } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { auth, receivedToken } from "../client";
import { useColors } from "../theme";
import { Button } from "../ui/Button";
import { Field, Fields } from "../ui/Field";
import { Note } from "../ui/Group";
import { Screen } from "../ui/Screen";
import { Skeleton, useSkeleton } from "../ui/skeleton";
import { Message } from "../ui/states";
import { Text } from "../ui/Text";

/** Opened from the reset e-mail, which works once and for a limited time. */
export default function NewPassword() {
  const { t } = useTranslation();
  const colors = useColors();
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [state, setState] = useState<"ready" | "busy" | "offline" | "refused" | "done">("ready");
  /** Undefined while the link is being checked; it can only be once. */
  const [token, setToken] = useState<string | null>();
  const skeleton = useSkeleton();
  const url = Linking.useLinkingURL();
  const checked = useRef<string | null>(null);
  useEffect(() => {
    if (!url || skeleton || checked.current === url) return;
    checked.current = url;
    receivedToken(url).then(setToken, () => setToken(null));
  }, [url, skeleton]);
  const { data: session } = auth.useSession();
  // The sign-in page only exists once the application knows that the session is closed.
  const done = state === "done" && !session;
  useEffect(() => { if (done) router.replace("/login?reset=1"); }, [done, router]);
  const leave = () => router.replace("/login");

  const save = async () => {
    setState("busy");
    const error = await auth.resetPassword({ newPassword: password, token: token ?? undefined }).then((r) => r.error, () => ({ status: 0 }));
    if (!error) {
      // Asked for from the settings: the server has just closed every session, this one included.
      await auth.signOut().catch(() => undefined);
      return setState("done");
    }
    setState(error.status === 400 ? "refused" : "offline");
  };

  if (token === undefined && !skeleton) return <Skeleton><NewPassword /></Skeleton>;
  if ((!token && !skeleton) || state === "refused") {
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
      <Button busy={state === "busy" || state === "done"} disabled={password.length < 8} onPress={() => void save()}>{t("new_password.save")}</Button>
    </Screen>
  );
}
