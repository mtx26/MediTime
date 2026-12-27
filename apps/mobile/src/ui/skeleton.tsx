import { sampleClient } from "@meditime/client/samples";
import { QueryClientProvider } from "@tanstack/react-query";
import { type ReactNode, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, View, type ViewStyle } from "react-native";
import { type Colors, Theme, useTheme } from "../theme";

/** The surfaces of a page; everything laid on them is grey until it is known. */
const surfaces = ["background", "card", "separator", "field"] as const satisfies (keyof Colors)[];

function greyed(colors: Colors): Colors {
  const { bar } = colors;
  const grey = Object.fromEntries(Object.entries(colors).map(([name, color]) => [name, typeof color === "string" ? bar : { background: bar, text: bar }])) as Colors;
  for (const name of surfaces) grey[name] = colors[name];
  return grey;
}

/** Whether this is drawn as a skeleton, with sample data: nothing may then open, start or take the keyboard by itself. */
export const useSkeleton = () => !!useTheme().around;

/**
 * What is on the way from the server, drawn at once: the page itself, filled with samples and greyed.
 * It therefore has the layout of the page on every screen, phone or tablet, and nothing jumps when the data arrives.
 * A page puts itself in it while it waits: `Screen` keeps its title and the way back. `part`: what is not a whole `Screen`.
 */
export function Skeleton({ part, children }: { part?: boolean; children: ReactNode }) {
  const theme = useTheme();
  const grey = useMemo(() => ({ ...theme, colors: greyed(theme.colors), around: theme }), [theme]);
  // A sample is missing: the page inside waits again. Nothing rather than a skeleton in a skeleton, without end.
  if (theme.around) return null;
  return <Theme value={grey}><QueryClientProvider client={sampleClient}>{part ? <Waiting style={styles.part}>{children}</Waiting> : children}</QueryClientProvider></Theme>;
}

/** In a skeleton, what can be neither touched nor read aloud. Elsewhere, its content alone. */
export function Inert({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  if (!useSkeleton()) return children;
  return <View pointerEvents="none" aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={style}>{children}</View>;
}

/** The body of a skeleton: said to be loading. Elsewhere, its content alone. */
export function Waiting({ children, style = styles.body }: { children: ReactNode; style?: ViewStyle }) {
  const { t } = useTranslation();
  if (!useSkeleton()) return children;
  return <View accessible accessibilityLabel={t("loading")} accessibilityRole="progressbar" style={style}><Inert style={style}>{children}</Inert></View>;
}

const styles = StyleSheet.create({ body: { flexGrow: 1, gap: 16 }, part: { gap: 16 } });
