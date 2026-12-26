import type { IntakesWidget, PillboxWidget, StockWidget, WidgetContent, WidgetEntry } from "@meditime/client";

export type Widgets = {
  intakes: WidgetEntry<WidgetContent<IntakesWidget>>[];
  stock: WidgetEntry<WidgetContent<StockWidget>>[];
  pillbox: WidgetEntry<WidgetContent<PillboxWidget>>[];
};
/** What the person chooses from in the widget itself. */
export type Choices = { all: { name: string; value: string }[]; pillbox: { name: string; value: string }[] };

/** A browser (development only) has no widget. */
export const showWidgets: (widgets: Widgets, choices: Choices) => Promise<void> = async () => undefined;
