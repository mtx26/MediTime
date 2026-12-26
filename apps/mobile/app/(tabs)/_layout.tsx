import Ionicons from "@expo/vector-icons/Ionicons";
import { deviceSettings } from "@meditime/client";
import { useMutation, useQuery } from "@tanstack/react-query";
import { DarkTheme, DefaultTheme, ThemeProvider, useRouter } from "expo-router";
import { NativeTabs } from "expo-router/native-tabs";
import { useCallback, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Platform } from "react-native";
import { mutations, queries } from "../../src/client";
import { useOpenNotification, usePushDevice } from "../../src/push";
import { isIos, useTheme } from "../../src/theme";
import { BrowserTabs } from "../../src/ui/BrowserTabs";
import { useWidgets } from "../../src/widgets/refresh";

/** Reminders are sent at an hour of the person's day, in their language: the server learns both from here. */
function useDeviceSettings() {
  const { i18n } = useTranslation();
  const { data } = useQuery(queries.settings());
  const { mutate } = useMutation(mutations.updateSettings());
  const news = JSON.stringify(deviceSettings(data, i18n.language));
  useEffect(() => { if (news !== "null") mutate(JSON.parse(news) as Parameters<typeof mutate>[0]); }, [news, mutate]);
}

/** The tab bar is the system's own: Liquid Glass on iPhone, Material on Android. */
export default function TabsLayout() {
  const { t } = useTranslation();
  const { colors, dark } = useTheme();
  const { data: notifications = [] } = useQuery(queries.notifications());
  const unread = notifications.filter((n) => !n.readAt).length;
  useDeviceSettings();
  usePushDevice();
  useWidgets();
  const router = useRouter();
  useOpenNotification(useCallback((page: string) => router.push(page), [router]));
  const badge = unread > 9 ? "9+" : unread ? String(unread) : undefined;
  if (Platform.OS === "web") return <BrowserTabs badge={badge} />;
  return (
    <ThemeProvider value={dark ? DarkTheme : DefaultTheme}>
      <NativeTabs
        tintColor={colors.primary}
        {...(!isIos && { backgroundColor: colors.card, indicatorColor: colors.selectedTab, iconColor: { default: colors.muted, selected: colors.soft.text }, labelStyle: { color: colors.muted }, labelVisibilityMode: "labeled" as const })}
      >
        <NativeTabs.Trigger name="(calendars)">
          <NativeTabs.Trigger.Icon sf="calendar" src={<NativeTabs.Trigger.VectorIcon family={Ionicons} name="calendar-outline" />} />
          <NativeTabs.Trigger.Label>{t("calendar_list.title")}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="shared-calendars">
          <NativeTabs.Trigger.Icon sf={{ default: "person.2", selected: "person.2.fill" }} src={<NativeTabs.Trigger.VectorIcon family={Ionicons} name="people-outline" />} />
          <NativeTabs.Trigger.Label>{t("shared_tab.title")}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="notifications">
          <NativeTabs.Trigger.Icon sf={{ default: "bell", selected: "bell.fill" }} src={<NativeTabs.Trigger.VectorIcon family={Ionicons} name="notifications-outline" />} />
          <NativeTabs.Trigger.Label>{t("notice.title")}</NativeTabs.Trigger.Label>
          {badge && <NativeTabs.Trigger.Badge>{badge}</NativeTabs.Trigger.Badge>}
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="settings">
          <NativeTabs.Trigger.Icon sf={{ default: "gearshape", selected: "gearshape.fill" }} src={<NativeTabs.Trigger.VectorIcon family={Ionicons} name="settings-outline" />} />
          <NativeTabs.Trigger.Label>{t("preferences.title")}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
      </NativeTabs>
    </ThemeProvider>
  );
}
