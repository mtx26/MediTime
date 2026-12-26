import { Asset } from "expo-asset";
import type { WidgetContent, WidgetEntry } from "@meditime/client";
import { intakes, pillbox, stock } from "./layouts.android";
import type { Widgets } from "./widgets";

const files: Record<string, number> = {
  logo: require("../../assets/widget-logo.png") as number,
  morning: require("../../assets/widget-icons/morning.png") as number,
  noon: require("../../assets/widget-icons/noon.png") as number,
  afternoon: require("../../assets/widget-icons/afternoon.png") as number,
  evening: require("../../assets/widget-icons/evening.png") as number,
  bedtime: require("../../assets/widget-icons/bedtime.png") as number,
  bag: require("../../assets/widget-icons/bag.png") as number,
};

/** A widget reads the pictures built into the application by their name, which is what `localUri` holds here. */
const pictures = Promise.all(Object.entries(files).map(async ([name, file]) =>
  [name, (await Asset.fromModule(file).downloadAsync()).localUri ?? ""] as const,
)).then(Object.fromEntries<string>, () => undefined);

/** Android draws the first calendar: its widgets have no settings of their own. */
export async function showWidgets(widgets: Widgets) {
  const built = await pictures;
  const all = <T,>(entries: WidgetEntry<WidgetContent<T>>[]) => ({
    entries: entries.map(({ date, props }) => ({ time: date.getTime(), props })), ...(built && { pictures: built }),
  });
  intakes.updateSnapshot(all(widgets.intakes));
  stock.updateSnapshot(all(widgets.stock));
  pillbox.updateSnapshot(all(widgets.pillbox));
}
