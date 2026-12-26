import { Asset } from "expo-asset";
import { File } from "expo-file-system";
import { widgetsDirectory } from "expo-widgets";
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
const directory = widgetsDirectory.replace(/\/?$/, "/");

/** Copied where the widgets read them, again at each start: an update may bring others. */
const pictures = Promise.all(Object.entries(files).map(async ([name, file]) => {
  const { localUri } = await Asset.fromModule(file).downloadAsync();
  if (!localUri) throw new Error(`No picture ${name}`);
  const copy = new File(`${directory}${name}.png`);
  if (copy.exists) copy.delete();
  await new File(localUri).copy(copy);
})).then(() => directory, () => undefined);

/** Android draws the first calendar: its widgets have no settings of their own. */
export async function showWidgets(widgets: Widgets) {
  const where = await pictures;
  const all = <T,>(entries: WidgetEntry<WidgetContent<T>>[]) => ({
    entries: entries.map(({ date, props }) => ({ time: date.getTime(), props })), ...(where && { pictures: where }),
  });
  intakes.updateSnapshot(all(widgets.intakes));
  stock.updateSnapshot(all(widgets.stock));
  pillbox.updateSnapshot(all(widgets.pillbox));
}
