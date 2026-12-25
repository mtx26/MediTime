import type { Form } from "@meditime/client";
import { Image } from "expo-image";
import { StyleSheet, View } from "react-native";
import { useFormat } from "../i18n";
import { Text } from "./Text";

const pictures: Record<number, number> = {
  0.25: require("../../assets/icons/pills/0.25_pills.png") as number,
  0.5: require("../../assets/icons/pills/0.50_pills.png") as number,
  0.75: require("../../assets/icons/pills/0.75_pills.png") as number,
  1: require("../../assets/icons/pills/1.00_pills.png") as number,
};

/**
 * Tablets as they look in the box: whole ones, then the part of the last one. Beyond four, one and its number.
 * The pictures are tablets: what is neither a tablet nor a capsule is written, with its unit.
 */
export function PillIcons({ count, form = "tablet" }: { count: number; form?: Form }) {
  const format = useFormat();
  if (form !== "tablet" && form !== "capsule") return <View style={styles.many}><Text size={18} weight="strong" center maxFontSizeMultiplier={1.2}>{format.quantity(count, form)}</Text></View>;
  const part = Math.round((count % 1) * 100) / 100;
  const pills = [...Array<number>(Math.floor(count)).fill(1), ...(part ? [part] : [])];
  if (pills.length > 4 || (part && !pictures[part])) {
    return <View style={styles.many}><Image source={pictures[1]} contentFit="contain" style={styles.half} /><Text size={18} weight="strong" maxFontSizeMultiplier={1.2}>{format.tablets(count)}</Text></View>;
  }
  return (
    <View style={styles.box}>
      {pills.map((size, i) => <Image key={i} source={pictures[size]} contentFit="contain" style={pills.length === 1 ? styles.one : styles.half} />)}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { width: "100%", height: "100%", flexDirection: "row", flexWrap: "wrap", alignItems: "center", alignContent: "center", justifyContent: "center" },
  many: { width: "100%", height: "100%", alignItems: "center", justifyContent: "center" },
  one: { width: "85%", height: "85%" },
  half: { width: "50%", height: "50%" },
});
