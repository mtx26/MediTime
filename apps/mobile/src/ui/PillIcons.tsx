import { type Form, isTilted, perLine, piecesOf, type Shape, tilt } from "@meditime/client";
import { StyleSheet, View } from "react-native";
import Svg, { G, Path } from "react-native-svg";
import { useFormat } from "../i18n";
import { useColors } from "../theme";
import { useSkeleton } from "./skeleton";
import { Text } from "./Text";

/** What goes in a box of the pillbox, as it looks, and its number: whole pieces, then the part of the last one. */
export function PillIcons({ count, form = "tablet" }: { count: number; form?: Form }) {
  const format = useFormat();
  const colors = useColors();
  const blue = useSkeleton() ? colors.bar : "#0D6EFD";
  const pieces = piecesOf(count, form), number = format.tablets(count);
  if (!pieces) {
    return (
      <View style={styles.box}>
        <Text size={22} weight="strong" center maxFontSizeMultiplier={1.2}>{number}</Text>
        <Text size={12} muted center maxFontSizeMultiplier={1.2} numberOfLines={2} adjustsFontSizeToFit>{format.quantity(count, form).replace(number, "").trim()}</Text>
      </View>
    );
  }
  const paint: Record<Shape["as"], object> = {
    solid: { fill: blue }, faint: { fill: blue, opacity: 0.2 }, line: { fill: "none", stroke: blue, strokeWidth: 10 }, score: { fill: "none", stroke: colors.card, strokeWidth: 8 },
  };
  const length = pieces.shapes.length, columns = perLine(length);
  const size = length === 1 ? styles.one : length === 2 ? styles.two : columns === 2 ? styles.four : styles.six;
  return (
    <View style={styles.box}>
      <View style={styles.pieces}>
        {pieces.shapes.map((shapes, index) => (
          <View key={index} style={size}>
            <Svg width="100%" height="100%" viewBox="0 0 160 160">
              <G transform={isTilted(form) ? tilt : undefined}>{shapes.map((shape, at) => <Path key={at} d={shape.d} {...paint[shape.as]} />)}</G>
            </Svg>
          </View>
        ))}
      </View>
      <Text size={pieces.many ? 20 : 16} weight="strong" center maxFontSizeMultiplier={1.2}>{pieces.many ? `× ${number}` : number}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { width: "100%", height: "100%", alignItems: "center", justifyContent: "center", paddingVertical: 2 },
  pieces: { flex: 1, alignSelf: "stretch", minHeight: 0, flexDirection: "row", flexWrap: "wrap", alignItems: "center", alignContent: "center", justifyContent: "center" },
  one: { width: "100%", height: "100%" },
  two: { width: "48%", height: "80%" },
  four: { width: "42%", height: "50%" },
  six: { width: "33%", height: "50%" },
});
