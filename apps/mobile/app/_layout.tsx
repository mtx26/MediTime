import "../src/i18n";
import { isOlder } from "@meditime/client";
import { QueryClientProvider, useQuery } from "@tanstack/react-query";
import Constants from "expo-constants";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { auth, onAccount, queries, queryClient } from "../src/client";
import { languageReady } from "../src/i18n";
import UpdateNeeded from "../src/screens/UpdateNeeded";
import { ThemeProvider, useTheme } from "../src/theme";
import { Screen } from "../src/ui/Screen";
import { Failure } from "../src/ui/states";
import { Toasts } from "../src/ui/Toasts";
import { clearWidgets } from "../src/widgets/refresh";

export default function RootLayout() {
  const [ready, setReady] = useState(false);
  useEffect(() => void languageReady.then(() => setReady(true)), []);
  if (!ready) return null;
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <QueryClientProvider client={queryClient}>
          <Application />
          <Toasts />
        </QueryClientProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

function Application() {
  const { colors, dark } = useTheme();
  const { data, isPending, error, refetch } = auth.useSession();
  const version = useQuery(queries.mobileVersion());
  const minimum = version.data?.minimumVersion;
  // The phone remembers the last session: it opens without waiting for the network.
  const userId = data ? data.user.id : isPending || error ? undefined : null;
  // During render, not in an effect: screens below must never read the previous account's cache.
  onAccount(userId);
  useEffect(() => { if (userId === null) void clearWidgets().catch(() => undefined); }, [userId]);

  const status = <StatusBar style={dark ? "light" : "dark"} />;
  if (minimum && isOlder(Constants.expoConfig?.version ?? "0", minimum)) return <>{status}<UpdateNeeded url={{ ios: version.data!.iosUrl, android: version.data!.androidUrl }} /></>;
  if (userId === undefined) return <>{status}<Screen center>{error && <Failure error={error} onRetry={() => void refetch()} />}</Screen></>;
  return (
    <>
      {status}
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
        <Stack.Protected guard={!!userId}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="add-calendar" options={{ presentation: "modal" }} />
          <Stack.Screen name="invite" options={{ presentation: "modal" }} />
          <Stack.Screen name="medicine" options={{ presentation: "fullScreenModal" }} />
          {/* The boxes are wide: the system turns the page, then back when leaving it. */}
          <Stack.Screen name="calendar/[calendarId]/pillbox" options={{ orientation: "landscape", presentation: "fullScreenModal" }} />
          <Stack.Screen name="calendar/[calendarId]/prescription" options={{ presentation: "fullScreenModal" }} />
          <Stack.Screen name="accept-invite" />
        </Stack.Protected>
        <Stack.Protected guard={!userId}>
          <Stack.Screen name="login" options={{ animation: "fade" }} />
        </Stack.Protected>
        <Stack.Screen name="reset-password-confirm" />
        {/* Outside the pages of an account: it must outlive the session it ends, to say so. */}
        <Stack.Screen name="delete-account" />
      </Stack>
    </>
  );
}
