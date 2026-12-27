import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Check, X } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import { failureOf, useAccounts, useTellFailure } from "../accounts";
import { auth, linkWith, openSession, queries, returnTo } from "../client";
import { useColors } from "../theme";
import { Button, IconButton } from "../ui/Button";
import { confirm } from "../ui/confirm";
import { Card, Group, Row, Tag } from "../ui/Group";
import { providers } from "../ui/provider-logos";
import { Screen } from "../ui/Screen";
import { Sheet } from "../ui/Sheet";
import { Skeleton } from "../ui/skeleton";
import { Failure } from "../ui/states";
import { Text } from "../ui/Text";

/** This page, where the providers and the e-mailed link come back. */
const page = "settings/linked";

export default function LinkedAccounts() {
  const { t } = useTranslation();
  const router = useRouter();
  const colors = useColors();
  const tell = useTellFailure();
  const accounts = useAccounts();
  // While it is not known, one line: the most common.
  const { data: enabled = accounts.data ? [] : ["google"] } = useQuery(queries.signInProviders());
  const { code, error: answered } = useLocalSearchParams<{ code?: string; error?: string }>();
  const [refused, setRefused] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  // The link of the e-mail opens a new session, recent enough for the server.
  const used = useRef<string>(undefined);
  useEffect(() => {
    if (!code || used.current === code) return;
    used.current = code;
    setConfirming(false);
    void openSession(`meditime://${page}?code=${code}`).then((opened) => setRefused(opened ? null : "link"), () => tell({ status: 0 }));
  }, [code, tell]);

  const failed = (error: { status: number }) => {
    // The server wants a recent sign-in: whoever finds this phone open must not add their own way in.
    if (error.status === 403) setConfirming(true);
    else tell(error);
  };
  const link = async (provider: string) => {
    setBusy(provider);
    setRefused(null);
    router.setParams({ error: undefined });
    try {
      const { error, refused: why } = await linkWith(provider, page);
      if (error) failed(error);
      else if (why) setRefused(why);
      else await accounts.refetch();
    } catch { tell({ status: 0 }); }
    setBusy(null);
  };
  const unlink = async (accountId: string) => {
    const error = await failureOf(auth.unlinkAccount({ accountId }));
    if (error) return failed(error);
    await accounts.refetch();
  };
  const problem = refused ?? answered;

  if (accounts.isError && !accounts.data) return <Screen center leave="back" tabs><Failure error={accounts.error} onRetry={() => void accounts.refetch()} /></Screen>;
  // One set up on this server, or already linked before it was removed.
  const shown = providers.filter(({ id }) => enabled.includes(id) || accounts.linked(id));
  const ways = (
    <Group>
      {shown.map(({ id, name, logo }) => {
        const account = accounts.linked(id);
        return (
          <Row
            key={id} title={name} height={64} left={<View style={styles.logo}>{accounts.data && logo(colors.text)}</View>}
            right={account ? (
              <View style={styles.linked}>
                <View><Tag tone="good" icon={Check}>{t("preferences.is_linked")}</Tag></View>
                <IconButton plain icon={X} label={t("sharing.remove", { name })} onPress={() => confirm({ title: t("sharing.remove_title", { name }), text: t("preferences.unlink_text"), yes: t("preferences.remove"), no: t("cancel"), onYes: () => void unlink(account.id) })} />
              </View>
            ) : <Button kind="soft" small busy={busy === id} disabled={!!busy} label={`${t("preferences.link")} : ${name}`} style={styles.link} onPress={() => void link(id)}>{t("preferences.link")}</Button>}
          />
        );
      })}
    </Group>
  );
  return (
    <Screen title={t("preferences.linked")} over={t("preferences.my_account")} leave="back" tabs>
      <Text size={16} muted style={styles.text}>{t("preferences.linked_text")}</Text>
      {!!problem && <Card style={{ backgroundColor: colors.warning.background }}><Text accessibilityRole="alert" size={15} color={colors.warning.text}>{t(problem === "link" ? "sign_in.link_refused" : problem === "account_already_linked_to_different_user" ? "preferences.link_taken" : "preferences.link_failed")}</Text></Card>}
      {accounts.data ? ways : <Skeleton part>{ways}</Skeleton>}
      <Sheet title={t("preferences.confirm_you")} text={t("preferences.confirm_you_text")} visible={confirming} onClose={() => setConfirming(false)}><SignInAgain /></Sheet>
    </Screen>
  );
}

/** Opening the link received by e-mail makes the recent sign-in that the server asks for. */
function SignInAgain() {
  const { t } = useTranslation();
  const { data } = auth.useSession();
  const tell = useTellFailure();
  const [state, setState] = useState<"ready" | "busy" | "sent">("ready");
  const email = data?.user.email ?? "";
  const send = async () => {
    setState("busy");
    const failed = await failureOf(returnTo(page).then((to) => auth.signIn.magicLink({ email, callbackURL: to, errorCallbackURL: to })));
    setState(failed ? "ready" : "sent");
    if (failed) tell(failed);
  };
  if (state === "sent") return <Card soft><Text accessibilityLiveRegion="polite" size={15}>{t("preferences.confirm_you_sent", { email })}</Text></Card>;
  return <Button busy={state === "busy"} onPress={() => void send()}>{t("preferences.confirm_you_send")}</Button>;
}

const styles = StyleSheet.create({
  text: { marginHorizontal: 6 },
  logo: { width: 28, alignItems: "center" },
  linked: { flexDirection: "row", alignItems: "center", marginRight: -10 },
  link: { alignSelf: "center", minWidth: 84 },
});
