import { Stack } from "expo-router";
import { useColors } from "../../../src/theme";

export const unstable_settings = { initialRouteName: "calendars" };

export default function CalendarsLayout() {
  const colors = useColors();
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }} />;
}
