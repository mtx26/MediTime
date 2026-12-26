import { Tabs } from "expo-router";
import { Bell, CalendarDays, type LucideIcon, Settings, Users } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { isIos, useColors } from "../theme";
import { Text } from "./Text";
import { useRoom } from "./wide";

const tabs: { name: string; icon: LucideIcon; text: string }[] = [
  { name: "(calendars)", icon: CalendarDays, text: "calendar_list.title" },
  { name: "shared-calendars", icon: Users, text: "shared_tab.title" },
  { name: "notifications", icon: Bell, text: "notice.title" },
  { name: "settings", icon: Settings, text: "preferences.title" },
];

/** Stands for the system's tab bar when the application runs in a browser, during development. */
export function BrowserTabs({ badge }: { badge?: string }) {
  const { t } = useTranslation();
  const colors = useColors();
  const { tabsAbove } = useRoom();
  const { top } = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={({ state, navigateToTab }) => (
        <View accessibilityRole="tablist" style={[styles.bar, tabsAbove ? [styles.above, { top: top + 6 }] : isIos ? styles.ios : styles.android, { backgroundColor: isIos ? colors.glass : colors.card }]}>
          {tabs.map(({ name, icon: Icon, text }) => {
            const selected = state.routes[state.index].name === name;
            const color = selected ? (isIos ? colors.primary : colors.soft.text) : colors.tab;
            const mark = { backgroundColor: selected ? colors.selectedTab : "transparent" };
            return (
              <Pressable key={name} accessibilityRole="tab" accessibilityState={{ selected }} onPress={() => { const route = state.routes.find((r) => r.name === name); if (route) navigateToTab(route.key); }} style={[styles.tab, isIos && [styles.pill, mark], tabsAbove && styles.word]}>
                <View style={[!isIos && [styles.indicator, mark], tabsAbove && styles.hidden]}>
                  <Icon size={isIos ? 24 : 22} color={color} strokeWidth={1.9} />
                  {name === "notifications" && badge && <View style={styles.badge}><Text size={10} weight="strong" color="#FFFFFF">{badge}</Text></View>}
                </View>
                <Text size={tabsAbove ? 15 : isIos ? 10.5 : 12} weight="semibold" color={isIos ? color : colors.text}>{t(text)}</Text>
              </Pressable>
            );
          })}
        </View>
      )}
    >
      {tabs.map(({ name }) => <Tabs.Screen key={name} name={name} />)}
    </Tabs>
  );
}

const styles = StyleSheet.create({
  bar: { position: "absolute", flexDirection: "row" },
  ios: { left: 16, right: 16, bottom: 22, height: 66, borderRadius: 33, padding: 4, boxShadow: "0 8px 28px rgba(0,0,0,0.12)" },
  android: { left: 0, right: 0, bottom: 0, height: 80, paddingTop: 12 },
  above: { alignSelf: "center", height: 44, borderRadius: 22, padding: 4, boxShadow: "0 4px 18px rgba(0,0,0,0.1)" },
  word: { flexGrow: 0, flexBasis: "auto", paddingHorizontal: 18 },
  hidden: { display: "none" },
  tab: { flex: 1, alignItems: "center", gap: 2 },
  pill: { borderRadius: 29, justifyContent: "center" },
  indicator: { width: 64, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  badge: { position: "absolute", top: -4, right: -8, minWidth: 16, height: 16, borderRadius: 8, paddingHorizontal: 4, alignItems: "center", backgroundColor: "#D92D20" },
});
