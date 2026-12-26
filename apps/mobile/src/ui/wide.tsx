import { Children, type ReactNode } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { isIos } from "../theme";

/** Width of the content of a page: lines short enough to read, or two things side by side on a tablet. */
export const columnWidth = { narrow: 640, wide: 1080 };

/** What the window has room for. A phone on its side is wide, but not a tablet. */
export function useRoom() {
  const { width, height } = useWindowDimensions();
  const tablet = height >= 600;
  return {
    /** Two columns, or seven days. */
    wide: tablet && width >= 800,
    /** An iPad puts the tabs at the top of the window, unless it is as narrow as a phone. */
    tabsAbove: isIos && tablet && width >= 700,
  };
}

/** Cards two by two on a tablet, one under the other on a phone. */
export function Pairs({ children }: { children: ReactNode }) {
  const { wide } = useRoom();
  const items = Children.toArray(children);
  if (!wide) return items;
  return Array.from({ length: Math.ceil(items.length / 2) }, (_, row) => (
    <View key={row} style={styles.row}>
      <View style={styles.half}>{items[row * 2]}</View>
      <View style={styles.half}>{items[row * 2 + 1]}</View>
    </View>
  ));
}

/** Two parts of a page: side by side on a tablet, one under the other on a phone. */
export function Columns({ children }: { children: [ReactNode, ReactNode] }) {
  const { wide } = useRoom();
  if (!wide) return children.map((part, index) => <View key={index} style={styles.part}>{part}</View>);
  return <View style={styles.columns}>{children.map((part, index) => <View key={index} style={[styles.part, styles.half]}>{part}</View>)}</View>;
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 16 },
  columns: { flexDirection: "row", gap: 24 },
  half: { flex: 1 },
  part: { gap: 16 },
});
