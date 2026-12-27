import { createContext, useContext } from "react";
import { StyleSheet, Text as NativeText, type TextProps, type TextStyle, useWindowDimensions, View } from "react-native";
import { shape, useColors } from "../theme";
import { useSkeleton } from "./skeleton";

type Props = TextProps & {
  size?: number;
  weight?: "medium" | "semibold" | "bold" | "strong";
  muted?: boolean;
  color?: string;
  center?: boolean;
};

/** `strong` is bold on both systems; the other weights follow each one's habits. */
export function Text({ size = shape.title, weight, muted, color, center, style, ...props }: Props) {
  const colors = useColors();
  const skeleton = useSkeleton();
  const inBar = useContext(InBar);
  const own: TextStyle = {
    fontSize: size,
    lineHeight: Math.round(size * (size > 22 ? 1.15 : 1.35)),
    color: color ?? (muted ? colors.muted : colors.text),
    ...(weight && { fontWeight: weight === "strong" ? "700" : shape[weight] }),
    ...(center && { textAlign: "center" }),
  };
  if (skeleton && !inBar) return <Bars {...props} own={own} center={center} style={style} />;
  return <NativeText {...props} style={[own, style]} />;
}

/** A text inside another one is part of its bars. */
const InBar = createContext(false);
/** Lines a text may take in a skeleton; the ones it does not have are cut off. */
const lines = Array.from({ length: 8 }, (_, line) => line);

/** The text itself, unseen, so that everything has its real size, and a bar over each of its lines. */
function Bars({ own, center, style, ...props }: TextProps & { own: TextStyle; center?: boolean }) {
  const { bar } = useColors();
  const { fontScale } = useWindowDimensions();
  const { fontWeight, lineHeight = own.lineHeight!, letterSpacing, ...box } = StyleSheet.flatten(style) ?? {};
  const line = lineHeight * Math.min(fontScale, props.maxFontSizeMultiplier || fontScale);
  return (
    <View style={box}>
      <View style={center ? styles.center : styles.start}>
        <InBar value><NativeText {...props} style={[own, { lineHeight, letterSpacing }, fontWeight && { fontWeight }, styles.unseen]} /></InBar>
        <View style={styles.bars}>{lines.map((at) => <View key={at} style={[styles.bar, { top: line * (at + 0.2), height: line * 0.6, backgroundColor: bar }]} />)}</View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  start: { alignSelf: "flex-start", maxWidth: "100%" },
  center: { alignSelf: "center", maxWidth: "100%" },
  unseen: { opacity: 0 },
  bars: { ...StyleSheet.absoluteFill, overflow: "hidden" },
  bar: { position: "absolute", left: 0, right: 0, borderRadius: 6 },
});
