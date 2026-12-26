import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { AppState, Platform } from "react-native";
import { mutations, queryClient } from "./client";
import { storage } from "./storage";
import { onActivityToken } from "./widgets/activities";

const native = Platform.OS !== "web";

// Shown even while the application is open: a reminder is not only for a phone left aside.
if (native) Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }) });

/** Kept once the question was put to whoever holds this phone. */
const asked = "push-asked";

export type PushStatus = "granted" | "denied" | "undetermined";

// In a browser (development only) there is nothing to ask: `localStorage.push = "denied"` shows that case.
async function read(): Promise<PushStatus | null> {
  if (!native) return globalThis.localStorage?.getItem("push") as PushStatus | null;
  const { status, canAskAgain }: { status: PushStatus; canAskAgain: boolean } = await Notifications.getPermissionsAsync();
  // Android says "denied" from the start, before anyone was asked.
  if (Platform.OS === "android" && status === "denied" && canAskAgain && !(await storage.get(asked))) return "undetermined";
  return status;
}

/** The page a notification names, when it names one of the application. */
const pageOf = (response: Notifications.NotificationResponse | null) => {
  const url = (response?.notification.request.content.data as { url?: unknown } | undefined)?.url;
  return typeof url === "string" && url.startsWith("/") && !url.startsWith("//") ? url : null;
};

function useOpenNativeNotification(open: (page: string) => void) {
  const response = Notifications.useLastNotificationResponse();
  const id = response?.notification.request.identifier;
  const page = pageOf(response ?? null);
  // Once for each notification: the last one stays known for as long as the application runs.
  useEffect(() => { if (id && page) open(page); }, [id, page, open]);
}

/** Touching a notification opens the page it is about, whether the application was open or not. A browser receives none. */
export const useOpenNotification = native ? useOpenNativeNotification : () => undefined;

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

/**
 * Asks once to notify, then tells the server where to reach this phone, for whoever is signed in
 * on it now. The server forgets it by itself when that sign-in ends.
 */
export function usePushDevice() {
  const { t } = useTranslation();
  const [status, setStatus] = usePushStatus();
  const channel = t("notice.title");
  useEffect(() => {
    if (!native || !status) return;
    if (status === "undetermined") {
      // Kept before the answer: coming back from the question reads the status again.
      return void storage.set(asked, "true").then(() => Notifications.requestPermissionsAsync()).then((answer) => setStatus(answer.status), () => undefined);
    }
    if (status !== "granted") return;
    const register = async (activityToken?: string) => {
      if (Platform.OS === "android") await Notifications.setNotificationChannelAsync("default", { name: channel, importance: Notifications.AndroidImportance.HIGH });
      const projectId = (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId;
      if (!projectId) return;
      const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
      await queryClient.getMutationCache().build(queryClient, mutations.registerDevice()).execute({ token, provider: "expo", platform: Platform.OS === "ios" ? "ios" : "android", projectId, deviceName: Constants.deviceName ?? null, activityToken });
      // The settings list the phones that are reached.
      void queryClient.invalidateQueries({ queryKey: ["devices"] });
    };
    // Without a network or the provider, the next opening tries again.
    void register().catch(() => undefined);
    return onActivityToken((token) => void register(token).catch(() => undefined));
  }, [status, setStatus, channel]);
}
