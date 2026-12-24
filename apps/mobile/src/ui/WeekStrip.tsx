import { addDays, type Day, daysBetween, today, weekDays } from "@meditime/client";
import { useEffect, useRef, useState } from "react";
import { FlatList, Pressable, StyleSheet, View } from "react-native";
import { useFormat } from "../i18n";
import { isIos, shape, useColors } from "../theme";
import { Text } from "./Text";

/** Weeks one can swipe to, before and after this one. */
const reach = 104;
const weeks = Array.from({ length: 2 * reach + 1 }, (_, index) => index - reach);

/** The days of a week; swiping shows the other weeks, on the same day. */
export function WeekStrip({ day, onShow }: { day: Day; onShow: (day: Day) => void }) {
  const colors = useColors();
  const list = useRef<FlatList<number>>(null);
  const [width, setWidth] = useState(0);
  const monday = weekDays(today())[0];
  const index = Math.floor(daysBetween(monday, day) / 7) + reach;
  const shown = useRef(index);
  useEffect(() => {
    if (!width || shown.current === index) return;
    shown.current = index;
    list.current?.scrollToIndex({ index, animated: false });
  }, [index, width]);
  const settled = (x: number) => {
    const next = Math.round(x / width);
    if (next === shown.current) return;
    onShow(addDays(day, (next - shown.current) * 7));
    shown.current = next;
  };
  return (
    <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)} style={[styles.strip, { backgroundColor: colors.card, borderRadius: shape.radius }]}>
      {width > 0 && (
        <FlatList
          // A new width (rotation) starts again from the shown week.
          key={width}
          ref={list}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          data={weeks}
          keyExtractor={String}
          initialScrollIndex={index}
          initialNumToRender={1}
          windowSize={3}
          getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
          onMomentumScrollEnd={(event) => settled(event.nativeEvent.contentOffset.x)}
          extraData={day}
          renderItem={({ item }) => <Week days={weekDays(addDays(monday, item * 7))} width={width} day={day} onShow={onShow} />}
        />
      )}
    </View>
  );
}

function Week({ days, width, day, onShow }: { days: Day[]; width: number; day: Day; onShow: (day: Day) => void }) {
  const colors = useColors();
  const format = useFormat();
  const now = today();
  return (
    <View style={[styles.week, { width }]}>
      {days.map((d) => {
        const selected = d === day;
        const mark = { backgroundColor: selected ? colors.primary : "transparent" };
        const name = selected ? (isIos ? colors.primary : colors.onPrimary) : d === now ? colors.primary : colors.muted;
        return (
          <Pressable key={d} accessibilityRole="button" accessibilityLabel={format.fullDay(d)} accessibilityState={{ selected }} onPress={() => onShow(d)} style={[styles.day, !isIos && mark]}>
            <Text size={12} color={name} maxFontSizeMultiplier={1.3}>{format.weekday(d)}</Text>
            <View style={[styles.number, isIos && mark]}>
              <Text size={17} weight="strong" color={selected ? colors.onPrimary : d === now ? colors.primary : colors.text} maxFontSizeMultiplier={1.3}>{Number(d.slice(8))}</Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { height: 72, overflow: "hidden" },
  week: { flexDirection: "row", padding: 6 },
  day: { flex: 1, height: 60, borderRadius: 16, alignItems: "center", justifyContent: "center", gap: 2 },
  number: { minWidth: 34, height: 30, borderRadius: 17, alignItems: "center", justifyContent: "center" },
});
