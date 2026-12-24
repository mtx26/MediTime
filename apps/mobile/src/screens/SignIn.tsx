import { useQuery } from "@tanstack/react-query";
import * as IntentLauncher from "expo-intent-launcher";
import * as Linking from "expo-linking";
import { useLocalSearchParams } from "expo-router";
import { Lock, Mail, Pill } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Platform, StyleSheet, View } from "react-native";
import { auth, openSession, queries } from "../client";
import { storage } from "../storage";
import { isIos, useColors } from "../theme";
import { Button } from "../ui/Button";
import { Field, Fields } from "../ui/Field";
import { Card } from "../ui/Group";
import { providers } from "../ui/provider-logos";
import { Screen } from "../ui/Screen";
import { Message } from "../ui/states";
import { Text } from "../ui/Text";

/** Address a link was asked for: the application may be closed while the e-mail is read. */
const asked = "sign-in-email";
const page = (path: string) => (Platform.OS === "web" ? `${location.origin}/${path}` : `meditime://${path}`);

const openMail = () => Platform.OS === "android"
  ? IntentLauncher.startActivityAsync("android.intent.action.MAIN", { category: "android.intent.category.APP_EMAIL" })
  : Linking.openURL("message://");

/** One page to sign in and to sign up: the link sent by e-mail opens the account if there is none. */
export default function SignIn() {
  const { t } = useTranslation();
  const colors = useColors();
  const { reset } = useLocalSearchParams<{ reset?: string }>();
  const [step, setStep] = useState<"email" | "sent" | "password" | "reset-sent">("email");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { data: enabled = [] } = useQuery(queries.signInProviders());

  // The link of the e-mail comes back here, with the session or the reason it was refused.
  const url = Linking.useLinkingURL();
  const handled = useRef<string | null>(null);
  useEffect(() => {
    if (!url || handled.current === url) return;
    const { hostname, path, queryParams } = Linking.parse(url);
    if ((hostname || path) !== "login" || !(queryParams?.cookie || queryParams?.error)) return;
    handled.current = url;
    void (async () => {
      setBusy(true);
      const address = await storage.get(asked);
      const opened = await (address ? openSession(url, address) : false);
      if (opened) await storage.remove(asked);
      else setError(t("sign_in.link_refused"));
    })().catch(() => setError(t("errors.network_error"))).finally(() => setBusy(false));
  }, [url, t]);

  /** Runs one request to the auth API and shows why it failed, in place. */
  const run = async (request: () => Promise<{ error: { status: number; code?: string } | null }>, done?: () => void) => {
    setBusy(true);
    setError(null);
    const failed = await request().then((r) => r.error, () => ({ status: 0, code: undefined }));
    setBusy(false);
    if (!failed) return done?.();
    setError(t(
      failed.code === "EMAIL_NOT_VERIFIED" ? "sign_in.confirm_first"
      : failed.status === 401 ? "sign_in.wrong_password"
      : failed.status === 429 ? "errors.too_many_requests"
      : failed.status === 0 ? "errors.network_error"
      : failed.status === 400 ? "errors.invalid_request"
      : "errors.internal_error",
    ));
  };
  const sendLink = async () => {
    await storage.set(asked, email);
    const to = page(Platform.OS === "web" ? "calendars" : "login");
    await run(() => auth.signIn.magicLink({ email, callbackURL: to, newUserCallbackURL: to, errorCallbackURL: page("login") }), () => setStep("sent"));
  };
  // The session is noticed by the root of the application, which leaves this page.
  const signIn = () => run(() => auth.signIn.email({ email, password }));
  const sendReset = () => run(() => auth.requestPasswordReset({ email, redirectTo: page("reset-password-confirm") }), () => setStep("reset-sent"));
  const go = (next: typeof step) => { setError(null); setStep(next); };
  const problem = error && <Text accessibilityRole="alert" size={15} color={colors.danger.text} center>{error}</Text>;

  if (step === "sent" || step === "reset-sent") {
    return (
      <Screen center leave="back" onLeave={() => go(step === "sent" ? "email" : "password")}>
        <Message
          icon={Mail}
          title={t("sign_in.check_email")}
          actions={<>
            {problem}
            <Button onPress={() => void openMail().catch(() => undefined)}>{t("sign_in.open_mail")}</Button>
            {step === "sent" && <>
              <Button kind="soft" icon={Lock} onPress={() => go("password")}>{t("sign_in.use_password")}</Button>
              <Button kind="text" busy={busy} onPress={() => void sendLink()}>{t("sign_in.send_again")}</Button>
            </>}
          </>}
        >
          {t(step === "sent" ? "sign_in.link_sent_phone" : "sign_in.reset_sent", { email })}
        </Message>
      </Screen>
    );
  }

  if (step === "password") {
    return (
      <Screen title={t("sign_in.password")} over={email} leave="back" onLeave={() => go("sent")}>
        <Fields>
          <Field label={t("sign_in.password")} secureTextEntry autoComplete="current-password" textContentType="password" autoFocus value={password} onChangeText={setPassword} returnKeyType="go" onSubmitEditing={() => password && void signIn()} />
        </Fields>
        {problem}
        <Button busy={busy} disabled={!password} onPress={() => void signIn()}>{t("sign_in.submit")}</Button>
        <Button kind="text" disabled={busy} onPress={() => void sendReset()}>{t("sign_in.forgot")}</Button>
      </Screen>
    );
  }

  const offered = providers.filter((p) => enabled.includes(p.id));
  const valid = /^\S+@\S+\.\S+$/.test(email);
  return (
    <Screen>
      <View style={styles.brand}>
        <View style={[styles.logo, { backgroundColor: colors.primary }]}><Pill size={44} color={colors.onPrimary} strokeWidth={2.2} /></View>
        <Text accessibilityRole="header" size={32} weight={isIos ? "strong" : "semibold"} color={colors.primary}>{t("app.name")}</Text>
        <Text size={16} muted center>{t("sign_in.pitch")}</Text>
      </View>
      {reset !== undefined && <Card soft><Text size={15}>{t("sign_in.password_changed")}</Text></Card>}
      <Fields>
        <Field label={t("sign_in.email")} placeholder={t("sign_in.email_example")} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="username" value={email} onChangeText={(text) => setEmail(text.trim())} returnKeyType="go" onSubmitEditing={() => valid && void sendLink()} />
      </Fields>
      {problem}
      <Button busy={busy} disabled={!valid} onPress={() => void sendLink()}>{t("sign_in.continue")}</Button>
      {offered.length > 0 && (
        <>
          <View style={styles.or}>
            <View style={[styles.rule, { backgroundColor: colors.separator }]} />
            <Text size={13} muted>{t("sign_in.or")}</Text>
            <View style={[styles.rule, { backgroundColor: colors.separator }]} />
          </View>
          <View style={styles.providers}>
            {offered.map(({ id, name, logo }) => (
              <Button key={id} kind="glass" mark={logo(colors.text)} disabled={busy} style={styles.provider} onPress={() => void run(() => auth.signIn.social({ provider: id, callbackURL: page("calendars"), errorCallbackURL: page("calendars") }))}>{name}</Button>
            ))}
          </View>
        </>
      )}
      <Text size={15} muted center style={styles.first}>{t("sign_in.first_time")}</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  brand: { alignItems: "center", gap: 8, marginTop: 44, marginBottom: 8 },
  logo: { width: 80, height: 80, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  or: { flexDirection: "row", alignItems: "center", gap: 12 },
  rule: { flex: 1, height: 1 },
  providers: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  provider: { flexGrow: 1, flexBasis: "45%", alignSelf: "auto" },
  first: { marginTop: "auto", paddingHorizontal: 24 },
});
