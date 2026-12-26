import { useRouter } from "expo-router";
import { ArrowLeft, ChevronLeft, type LucideIcon, X } from "lucide-react-native";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { KeyboardAvoidingView, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { isIos, useColors } from "../theme";
import { IconButton } from "./Button";
import { Text } from "./Text";
import { columnWidth, useRoom } from "./wide";

type Props = {
  title?: string;
  /** Whose page it is: the calendar's name. */
  over?: string;
  /** `close` leaves something being done, `back` goes up. */
  leave?: "back" | "close";
  /** Instead of simply leaving: to ask first, for instance. */
  onLeave?: () => void;
  action?: { icon: LucideIcon; label: string; onPress: () => void };
  /** Stays at the bottom, above the content. */
  footer?: ReactNode;
  /** Under the tab bar: the content ends above it. */
  tabs?: boolean;
  /** Over everything else: the floating button of Android. */
  floating?: ReactNode;
  onRefresh?: () => void;
  /** Stays at the top of a centred screen. */
  above?: ReactNode;
  /** Vertical centring, for screens that hold one message. */
  center?: boolean;
  /** Has enough to fill a tablet: see `Pairs` and `Columns`. */
  wide?: boolean;
  children: ReactNode;
};

/** Space the tab bar takes at the bottom, over the content. */
export const tabBarHeight = isIos ? 66 : 80;

/** Every page: its header the way each system draws it, then the content. */
export function Screen({ title, over, leave, onLeave, action, footer, tabs, floating, onRefresh, center, above, wide, children }: Props) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { t } = useTranslation();
  const room = useRoom();
  const column = [styles.column, wide && room.wide && { maxWidth: columnWidth.wide }];
  // Beside the buttons of the page, or alone, the tabs of an iPad take the top.
  const topRow = !!(leave || action) || (tabs && room.tabsAbove);
  const goBack = onLeave ?? (() => (router.canGoBack() ? router.back() : router.replace("/calendars")));
  const left = leave && <IconButton icon={leave === "close" ? X : isIos ? ChevronLeft : ArrowLeft} label={t(leave === "close" ? "cancel" : "back")} onPress={goBack} />;
  const right = action && <IconButton icon={action.icon} label={action.label} onPress={action.onPress} />;
  const bottom = tabs ? tabBarHeight + insets.bottom + (floating ? 88 : 24) : insets.bottom + 24;
  return (
    <KeyboardAvoidingView behavior={isIos ? "padding" : undefined} style={[styles.page, { backgroundColor: colors.background }]}>
      {!isIos && title && (
        <View style={[styles.appBar, column, { paddingTop: insets.top }]}>
          {left ?? <View style={{ width: 12 }} />}
          <View style={styles.fill}>
            <Text accessibilityRole="header" size={left ? 22 : 28}>{title}</Text>
            {!!over && <Text size={13} muted>{over}</Text>}
          </View>
          {right}
        </View>
      )}
      <ScrollView
        style={styles.fill}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        contentContainerStyle={[styles.content, column, {
          paddingTop: isIos || !title ? insets.top + (topRow && isIos ? 60 : 12) : 8,
          paddingBottom: footer ? 16 : bottom,
        }, center && styles.center]}
        refreshControl={onRefresh && <RefreshControl refreshing={false} onRefresh={onRefresh} tintColor={colors.muted} progressViewOffset={isIos ? insets.top : 0} />}
      >
        {isIos && title && (
          <View style={styles.title}>
            {!!over && <Text size={15} weight="semibold" muted>{over}</Text>}
            <Text accessibilityRole="header" size={34} weight="bold" style={{ letterSpacing: -0.6 }}>{title}</Text>
          </View>
        )}
        {above}
        {center ? <View style={styles.centered}>{children}</View> : children}
      </ScrollView>
      {isIos && (
        <>
          {/* The page scrolls under the clock: it stays readable. */}
          <View pointerEvents="none" style={[styles.clock, { height: insets.top, backgroundColor: colors.background }]} />
          {(left || right) && <View pointerEvents="box-none" style={[styles.buttons, column, { top: insets.top + 6 }]}>{left ?? <View />}{right}</View>}
        </>
      )}
      {floating && <View pointerEvents="box-none" style={[styles.floating, { bottom: tabBarHeight + insets.bottom + 16 }]}>{floating}</View>}
      {footer && (
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) + 8, borderTopColor: isIos ? "transparent" : colors.separator }]}>
          <View style={styles.column}>{footer}</View>
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  fill: { flex: 1 },
  /** On tablets, lines stay short enough to read. */
  column: { width: "100%", maxWidth: columnWidth.narrow, alignSelf: "center" },
  appBar: { flexDirection: "row", alignItems: "center", gap: 4, minHeight: 56, paddingHorizontal: 8, paddingBottom: 4 },
  content: { flexGrow: 1, gap: 16, paddingHorizontal: 16 },
  center: { flexGrow: 1 },
  centered: { flex: 1, alignItems: "center", justifyContent: "center", gap: 14, paddingHorizontal: 12, paddingBottom: 40 },
  title: { paddingHorizontal: 6 },
  clock: { position: "absolute", top: 0, left: 0, right: 0, opacity: 0.92 },
  buttons: { position: "absolute", flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 16 },
  floating: { position: "absolute", right: 16 },
  footer: { paddingHorizontal: 16, paddingTop: 12, borderTopWidth: 1 },
});
