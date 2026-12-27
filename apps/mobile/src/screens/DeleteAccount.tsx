import * as Linking from "expo-linking";
import { Redirect, useRouter } from "expo-router";
import { Clock, UserX } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { auth, receivedToken } from "../client";
import { useColors } from "../theme";
import { Button } from "../ui/Button";
import { Screen } from "../ui/Screen";
import { Skeleton, useSkeleton } from "../ui/skeleton";
import { Message } from "../ui/states";
import { Text } from "../ui/Text";
import { toast } from "../ui/Toasts";

/** Opened from the confirmation e-mail: the account is deleted by the button, never by the link itself. */
export default function DeleteAccount() {
  const { t } = useTranslation();
  const colors = useColors();
  const router = useRouter();
  const { data: session } = auth.useSession();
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
  // The sign-in page only exists once the application knows that the session is gone.
  const done = state === "done" && !session;
  useEffect(() => { if (done) router.replace("/login"); }, [done, router]);
  const keep = () => router.replace("/settings/account");

  const remove = async () => {
    setState("busy");
    const error = await auth.deleteUser({ token: token ?? undefined }).then((r) => r.error, () => ({ status: 0 }));
    if (error) return setState(error.status === 0 || error.status >= 500 ? "offline" : "refused");
    // The server has closed every session; the phone forgets its own.
    await auth.signOut().catch(() => undefined);
    // Said over the pages: the one shown changes by itself when the session ends.
    toast(t("preferences.deleted"));
    setState("done");
  };

  // Only the account itself can confirm: signed out, there is nothing to delete from here.
  if (!session && state !== "done") return <Redirect href="/login" />;
  if (token === undefined && !skeleton) return <Skeleton><DeleteAccount /></Skeleton>;
  if ((!token && !skeleton) || state === "refused") {
    return <Screen center leave="close" onLeave={keep}><Message icon={Clock} tone="warning" title={t("new_password.expired_title")} actions={<Button onPress={keep}>{t("preferences.delete_keep")}</Button>}>{t("preferences.delete_expired")}</Message></Screen>;
  }
  return (
    <Screen center leave="close" onLeave={keep}>
      <Message
        icon={UserX} tone="warning" title={t("preferences.delete_title")}
        actions={<>
          {state === "offline" && <Text accessibilityRole="alert" size={15} color={colors.danger.text} center>{t("errors.network_error")}</Text>}
          <Button kind="danger" busy={state === "busy" || state === "done"} onPress={() => void remove()}>{t("preferences.delete_final")}</Button>
          <Button kind="text" disabled={state !== "ready" && state !== "offline"} onPress={keep}>{t("preferences.delete_keep")}</Button>
        </>}
      >
        {t("preferences.delete_text")}
      </Message>
    </Screen>
  );
}
