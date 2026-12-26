import { Asset } from "expo-asset";
import { File } from "expo-file-system";
import { widgetsDirectory } from "expo-widgets";
import { intakes, pillbox, stock } from "./layouts.ios";
import type { Choices, Widgets } from "./widgets";

/** A widget only reads files of the folder it shares with the application. */
export const logo = (async () => {
  const shared = new File(widgetsDirectory, "logo.png");
  const { localUri } = await Asset.fromModule(require("../../assets/widget-logo.png") as number).downloadAsync();
  if (!localUri) return undefined;
  // Written again at each start: an update may bring another one.
  if (shared.exists) shared.delete();
  await new File(localUri).copy(shared);
  return shared.uri;
})().catch(() => undefined);

export async function showWidgets(widgets: Widgets, choices: Choices) {
  intakes.updateTimeline(widgets.intakes);
  stock.updateTimeline(widgets.stock);
  pillbox.setConfigurationParameterEnum("calendar", choices.pillbox);
  const mark = await logo;
  pillbox.updateTimeline(widgets.pillbox.map(({ date, props }) => ({ date, props: mark ? { ...props, logo: mark } : props })));
  intakes.setConfigurationParameterEnum("calendar", choices.all);
  stock.setConfigurationParameterEnum("calendar", choices.all);
}
