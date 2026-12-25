import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { AppState, Platform } from "react-native";
import { mutations, queryClient } from "./client";
import { storage } from "./storage";

const native = Platform.OS !== "web";
/** The token this phone registered, kept to take it back when signing out. */
const key = "push_token";

// Shown even while the application is open: a reminder is not only for a phone left aside.
if (native) Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }) });

export type PushStatus = "granted" | "denied" | "undetermined";

// In a browser (development only) there is nothing to ask: `localStorage.push = "denied"` shows that case.
const read = async (): Promise<PushStatus | null> => (native ? (await Notifications.getPermissionsAsync()).status : (globalThis.localStorage?.getItem("push") as PushStatus | null));

/** Whether this phone lets MediTime notify. It is read again when coming back: the answer changes in the system's settings. Null while unknown. */
export function usePushStatus() {
  const [status, setStatus] = useState<PushStatus | null>(null);
  useEffect(() => {
    const check = () => void read().then(setStatus, () => undefined);
    check();
    const subscription = AppState.addEventListener("change", (state) => { if (state === "active") check(); });
    return () => subscription.remove();
  }, []);
  return [status, setStatus] as const;
}

/** Asks once to notify, then tells the server where to reach this phone, for whoever is signed in on it now. */
export function usePushDevice() {
  const { t } = useTranslation();
  const [status, setStatus] = usePushStatus();
  const channel = t("notice.title");
  useEffect(() => {
    if (!native || !status) return;
    if (status === "undetermined") return void Notifications.requestPermissionsAsync().then((asked) => setStatus(asked.status), () => undefined);
    if (status !== "granted") return;
    void (async () => {
      if (Platform.OS === "android") await Notifications.setNotificationChannelAsync("default", { name: channel, importance: Notifications.AndroidImportance.HIGH });
      const projectId = (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId;
      if (!projectId) return;
      const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
      await queryClient.getMutationCache().build(queryClient, mutations.registerDevice()).execute({ token, provider: "expo", platform: Platform.OS === "ios" ? "ios" : "android", projectId, deviceName: Constants.deviceName ?? null });
      await storage.set(key, token);
      // The settings list the phones that are reached.
      void queryClient.invalidateQueries({ queryKey: ["devices"] });
      // Without a network or the provider, the next opening tries again.
    })().catch(() => undefined);
  }, [status, setStatus, channel]);
}

/** Before signing out: the next person on this phone must not receive this one's reminders. */
export async function forgetDevice() {
  const token = await storage.get(key).catch(() => null);
  if (!token) return;
  await queryClient.getMutationCache().build(queryClient, mutations.unregisterDevice()).execute(token);
  await storage.remove(key);
}
