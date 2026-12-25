import { useState } from "react";
import { useTranslation } from "react-i18next";
import { failureOf, useAccounts, useTellFailure } from "../accounts";
import { auth, returnTo } from "../client";
import { useColors } from "../theme";
import { useRouter } from "expo-router";
import { Button } from "../ui/Button";
import { Field, Fields } from "../ui/Field";
import { Card, Note } from "../ui/Group";
import { Screen } from "../ui/Screen";
import { Failure, Loading } from "../ui/states";
import { Text } from "../ui/Text";
import { toast } from "../ui/Toasts";

export default function Password() {
  const { t } = useTranslation();
  const accounts = useAccounts();
  if (accounts.isError && !accounts.data) return <Screen center leave="back" tabs><Failure error={accounts.error} onRetry={() => void accounts.refetch()} /></Screen>;
  if (!accounts.data) return <Screen title={t("sign_in.password")} over={t("preferences.my_account")} leave="back" tabs><Loading cards={1} /></Screen>;
  if (accounts.linked("credential")) return <Change />;
  // Opened with a link or a provider: the address is confirmed again before the account gets a password.
  return (
    <Screen title={t("sign_in.password")} over={t("preferences.my_account")} leave="back" tabs>
      <Text size={16} muted style={{ marginHorizontal: 6 }}>{t("preferences.no_password")}</Text>
      <Emailed label={t("preferences.choose_password")} kind="primary" />
    </Screen>
  );
}

function Change() {
  const { t } = useTranslation();
  const router = useRouter();
  const colors = useColors();
  const tell = useTellFailure();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [state, setState] = useState<"ready" | "busy" | "wrong">("ready");
  const save = async () => {
    setState("busy");
    // Whoever knew the previous one must not stay signed in elsewhere.
    const failed = await failureOf(auth.changePassword({ currentPassword: current, newPassword: next, revokeOtherSessions: true }));
    setState(failed?.status === 400 ? "wrong" : "ready");
    if (failed) { if (failed.status !== 400) tell(failed); return; }
    toast(t("preferences.password_changed"));
    router.back();
  };
  return (
    <Screen title={t("sign_in.password")} over={t("preferences.my_account")} leave="back" tabs>
      <Fields>
        <Field label={t("preferences.current_password")} secureTextEntry autoComplete="current-password" textContentType="password" value={current} onChangeText={(text) => { setCurrent(text); setState("ready"); }} />
        <Field label={t("preferences.new_password")} secureTextEntry autoComplete="new-password" textContentType="newPassword" maxLength={128} value={next} onChangeText={setNext} />
      </Fields>
      {state === "wrong" ? <Note color={colors.danger.text}>{t("preferences.wrong_password")}</Note> : <Note>{t("new_password.rule")}</Note>}
      <Button busy={state === "busy"} disabled={!current || next.length < 8} onPress={() => void save()}>{t("calendar_week.save")}</Button>
      <Emailed label={t("sign_in.forgot")} kind="text" />
    </Screen>
  );
}

function Emailed({ label, kind }: { label: string; kind: "primary" | "text" }) {
  const { t } = useTranslation();
  const { data } = auth.useSession();
  const tell = useTellFailure();
  const [state, setState] = useState<"ready" | "busy" | "sent">("ready");
  const email = data?.user.email ?? "";
  const send = async () => {
    setState("busy");
    const failed = await failureOf(returnTo("reset-password-confirm").then((redirectTo) => auth.requestPasswordReset({ email, redirectTo })));
    setState(failed ? "ready" : "sent");
    if (failed) tell(failed);
  };
  if (state === "sent") return <Card soft><Text accessibilityLiveRegion="polite" size={15}>{t("preferences.password_sent", { email })}</Text></Card>;
  return <Button kind={kind} busy={state === "busy"} onPress={() => void send()}>{label}</Button>;
}
