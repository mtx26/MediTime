import type { IntakesWidget, PillboxWidget, StockWidget, WidgetContent, WidgetLine, WidgetMoment } from "@meditime/client";
import { AccessoryWidgetBackground, Gauge, HStack, Image, ProgressView, RoundedRectangle, Spacer, Text, VStack, ZStack } from "@expo/ui/swift-ui";
import { background, containerBackground, font, foregroundStyle, frame, gaugeStyle, layoutPriority, lineLimit, minimumScaleFactor, padding, privacySensitive, progressViewStyle, renderingMode, resizable, scaleEffect, shapes, strokeBorder, tint, widgetURL } from "@expo/ui/swift-ui/modifiers";
import { createWidget, type WidgetEnvironment } from "expo-widgets";

/*
 * Each function below is sent as text to the widget, which runs it outside the application: it
 * may only use what it receives and the components of `@expo/ui`. That is why colours and small
 * helpers are written again in each one.
 */
type Choice = { calendar?: string };

function Intakes(content: WidgetContent<IntakesWidget>, env: WidgetEnvironment<Choice>) {
  "widget";
  const dark = env.colorScheme === "dark";
  const text = dark ? "#F5F5F7" : "#111111", muted = dark ? "#A1A1A6" : "#6E6E73", card = dark ? "#1C1C1E" : "#FFFFFF";
  const colors = dark
    ? { morning: "#FF453A", noon: "#30D158", afternoon: "#FF9F0A", evening: "#5E9BFF", bedtime: "#BF5AF2" }
    : { morning: "#FF3B30", noon: "#34C759", afternoon: "#FF9500", evening: "#5E9BFF", bedtime: "#AF52DE" };
  const icons = { morning: "sunrise", noon: "sun.max", afternoon: "cloud.sun", evening: "moon", bedtime: "bed.double" } as const;
  const shown = content.calendars.find(({ id }) => id === env.configuration?.calendar) ?? content.calendars[0];
  const family = env.widgetFamily;
  const locked = family === "accessoryRectangular" || family === "accessoryInline";
  const page = [containerBackground(locked ? "clear" : card, "widget"), widgetURL(shown ? `meditime:/${`/calendar/${shown.id}`}` : "meditime://calendars")];
  const names = content.hidden ? [privacySensitive()] : [];

  if (!shown || shown.empty || !shown.next) {
    const message = shown?.empty ?? content.empty;
    if (locked) return <Text modifiers={[font({ size: 14, weight: "medium" }), ...page]}>{message}</Text>;
    return (
      <VStack alignment="leading" spacing={2} modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: "leading" }), ...page]}>
        {shown && <Text modifiers={[font({ size: 13 }), foregroundStyle(muted)]}>{shown.calendar}</Text>}
        <Text modifiers={[font({ size: 16, weight: "bold" }), foregroundStyle(text)]}>{message}</Text>
      </VStack>
    );
  }

  const next = shown.next;
  if (family === "accessoryInline") return <Text modifiers={page}>{content.hidden ? `${next.title}, ${shown.calendar}` : `${next.title} : ${next.lines.map(({ name }) => name).join(", ")}`}</Text>;
  if (locked) {
    // Two lines are left under the title: the second one says how many more there are.
    const [first, second, ...others] = next.lines.map(({ name, quantity }) => `${name} ${quantity}`);
    const lines = content.hidden ? [content.hidden] : [first, second && (others.length > 0 ? `${second}, +${others.length}` : second)];
    return (
      <VStack alignment="leading" spacing={0} modifiers={[frame({ maxWidth: Infinity, alignment: "leading" }), ...page]}>
        <HStack spacing={4}>
          <Image systemName={icons[next.id]} size={12} />
          <Text modifiers={[font({ size: 14, weight: "bold" }), lineLimit(1)]}>{`${next.title}, ${shown.calendar}`}</Text>
        </HStack>
        {lines.map((line, index) => line && <Text key={index} modifiers={[font({ size: 14 }), lineLimit(1)]}>{line}</Text>)}
      </VStack>
    );
  }

  const list = (lines: WidgetLine[], color: string, size: number, room: number) => {
    const fits = lines.length <= room ? lines : lines.slice(0, room - 1);
    return (
      <VStack alignment="leading" spacing={size > 12 ? 3 : 2}>
        {fits.map(({ name, quantity }, index) => (
          <HStack key={index} spacing={4}>
            <Text modifiers={[font({ size }), foregroundStyle(text), lineLimit(1), ...names]}>{name}</Text>
            <Spacer minLength={2} />
            <Text modifiers={[font({ size: size > 12 ? 13 : size, weight: "bold" }), foregroundStyle(color), lineLimit(1), layoutPriority(1), ...(size > 12 ? [padding({ horizontal: 7, vertical: 2 }), background(`${color}22`, shapes.roundedRectangle({ cornerRadius: 7 }))] : [])]}>{quantity}</Text>
          </HStack>
        ))}
        {fits.length < lines.length && <Text modifiers={[font({ size }), foregroundStyle(muted)]}>{`+${lines.length - fits.length}`}</Text>}
      </VStack>
    );
  };

  if (family === "systemSmall") return (
    <VStack alignment="leading" spacing={1} modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: "topLeading" }), ...page]}>
      <HStack spacing={9}>
        <Image systemName={icons[next.id]} size={17} color={colors[next.id]} modifiers={[frame({ width: 34, height: 34 }), background(`${colors[next.id]}26`, shapes.roundedRectangle({ cornerRadius: 11 }))]} />
        <VStack alignment="leading" spacing={0}>
          <Text modifiers={[font({ size: 16, weight: "bold" }), foregroundStyle(text), lineLimit(1), minimumScaleFactor(0.7)]}>{next.title}</Text>
          <Text modifiers={[font({ size: 12.5 }), foregroundStyle(muted), lineLimit(1)]}>{shown.calendar}</Text>
        </VStack>
      </HStack>
      <Spacer minLength={4} />
      {list(next.lines, colors[next.id], 14, 3)}
    </VStack>
  );

  // Three moments fit side by side: when a day has more, those around the coming one.
  const coming = shown.day.findIndex(({ id, lines }) => id === next.id && lines.length > 0);
  const from = Math.max(0, Math.min(coming < 0 ? 0 : coming, shown.day.length - 3));
  // Nothing today, but something tomorrow.
  const day: WidgetMoment[] = shown.day.length > 0 ? shown.day.slice(from, from + 3) : [next];
  return (
    <VStack alignment="leading" spacing={7} modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: "topLeading" }), ...page]}>
      <HStack>
        <Text modifiers={[font({ size: 16, weight: "bold" }), foregroundStyle(text)]}>{shown.title}</Text>
        <Spacer />
        <Text modifiers={[font({ size: 13 }), foregroundStyle(muted), lineLimit(1)]}>{shown.calendar}</Text>
      </HStack>
      <HStack alignment="top" spacing={7}>
        {day.map((moment) => (
          <VStack key={moment.id} alignment="leading" spacing={4} modifiers={[padding({ horizontal: 9, vertical: 8 }), frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: "topLeading" }), background(moment.id === next.id && shown.day.includes(moment) ? `${colors[moment.id]}22` : dark ? "#2C2C2E" : "#F4F4F7", shapes.roundedRectangle({ cornerRadius: 14 }))]}>
            <HStack spacing={4}>
              <Image systemName={icons[moment.id]} size={12} color={colors[moment.id]} />
              <Text modifiers={[font({ size: 13, weight: "bold" }), foregroundStyle(text), lineLimit(1), minimumScaleFactor(0.8)]}>{moment.title}</Text>
            </HStack>
            {list(moment.lines, colors[moment.id], 11, 4)}
          </VStack>
        ))}
      </HStack>
    </VStack>
  );
}

function Stock(content: WidgetContent<StockWidget>, env: WidgetEnvironment<Choice>) {
  "widget";
  const dark = env.colorScheme === "dark";
  const text = dark ? "#F5F5F7" : "#111111", muted = dark ? "#A1A1A6" : "#6E6E73", card = dark ? "#1C1C1E" : "#FFFFFF";
  const warm = dark ? "#FF9F0A" : "#E07B00";
  const shown = content.calendars.find(({ id }) => id === env.configuration?.calendar) ?? content.calendars[0];
  const locked = env.widgetFamily === "accessoryCircular";
  const page = [containerBackground(locked ? "clear" : card, "widget"), widgetURL(shown ? `meditime:/${`/calendar/${shown.id}/stock-alerts`}` : "meditime://calendars")];
  if (locked) return (
    <ZStack modifiers={page}>
      <AccessoryWidgetBackground />
      <HStack spacing={2}>
        <Image systemName="bag" size={16} />
        <Text modifiers={[font({ size: 17, weight: "bold" })]}>{shown ? String(shown.count) : "–"}</Text>
      </HStack>
    </ZStack>
  );
  const first = shown?.first;
  return (
    <VStack alignment="leading" spacing={1} modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: "topLeading" }), ...page]}>
      {shown && (
        <HStack spacing={9}>
          <Image systemName="bag" size={17} color={warm} modifiers={[frame({ width: 34, height: 34 }), background(`${warm}26`, shapes.roundedRectangle({ cornerRadius: 11 }))]} />
          <VStack alignment="leading" spacing={0}>
            <Text modifiers={[font({ size: 16, weight: "bold" }), foregroundStyle(text), lineLimit(1), minimumScaleFactor(0.7)]}>{shown.title}</Text>
            <Text modifiers={[font({ size: 12.5 }), foregroundStyle(muted), lineLimit(1)]}>{shown.calendar}</Text>
          </VStack>
        </HStack>
      )}
      <Spacer minLength={4} />
      {first ? (
        <VStack alignment="leading" spacing={2}>
          <Text modifiers={[font({ size: 17, weight: "bold" }), foregroundStyle(text), lineLimit(1), minimumScaleFactor(0.8), ...(content.hidden ? [privacySensitive()] : [])]}>{first.name}</Text>
          <Text modifiers={[font({ size: 13 }), foregroundStyle(muted), lineLimit(1)]}>{shown.count > 1 ? `${first.left}, +${shown.count - 1}` : first.left}</Text>
          <ProgressView value={first.share} modifiers={[progressViewStyle("linear"), tint("#FF9F0A"), scaleEffect({ x: 1, y: 1.8 }), padding({ top: 6, bottom: 2 })]} />
        </VStack>
      ) : <Text modifiers={[font({ size: 16, weight: "bold" }), foregroundStyle(text)]}>{shown?.empty ?? content.empty}</Text>}
    </VStack>
  );
}

function PillboxToFill(content: WidgetContent<PillboxWidget> & { logo?: string }, env: WidgetEnvironment<Choice>) {
  "widget";
  const dark = env.colorScheme === "dark";
  const text = dark ? "#F5F5F7" : "#111111", muted = dark ? "#A1A1A6" : "#6E6E73", card = dark ? "#1C1C1E" : "#FFFFFF", primary = dark ? "#0A84FF" : "#007AFF";
  const shown = content.calendars.find(({ id }) => id === env.configuration?.calendar) ?? content.calendars[0];
  const locked = env.widgetFamily === "accessoryCircular";
  const page = [containerBackground(locked ? "clear" : card, "widget"), widgetURL(shown ? `meditime:/${shown.fill?.page ?? `/calendar/${shown.id}`}` : "meditime://calendars")];
  if (locked) return (
    <ZStack modifiers={page}>
      <Gauge value={shown?.daysLeft ?? 0} min={0} max={7} modifiers={[gaugeStyle("circularCapacity")]} />
      <Image uiImage={content.logo} modifiers={[resizable(), renderingMode("template"), frame({ width: 22, height: 22 })]} />
    </ZStack>
  );
  const small = env.widgetFamily === "systemSmall";
  const logo = <Image uiImage={content.logo} modifiers={[resizable(), frame({ width: 23, height: 23 }), padding({ all: 8.5 }), background(`${primary}26`, shapes.roundedRectangle({ cornerRadius: 13 }))]} />;
  const words = (
    <VStack alignment="leading" spacing={1}>
      <Text modifiers={[font({ size: small ? 15 : 17, weight: "bold" }), foregroundStyle(text), lineLimit(2), minimumScaleFactor(0.8)]}>{shown?.title ?? content.empty}</Text>
      {shown && <Text modifiers={[font({ size: 12.5 }), foregroundStyle(muted), lineLimit(small ? 2 : 1), minimumScaleFactor(0.8)]}>{[shown.calendar, shown.week].filter(Boolean).join(", ")}</Text>}
    </VStack>
  );
  if (small) return (
    <VStack alignment="leading" modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: "topLeading" }), ...page]}>
      {logo}
      <Spacer minLength={4} />
      {words}
    </VStack>
  );
  // Dashed while it is to fill; once ready, the days still to come are coloured.
  const box = (index: number) => shown?.fill
    ? <RoundedRectangle cornerRadius={10} modifiers={[foregroundStyle("clear"), strokeBorder({ shape: "roundedRectangle", cornerRadius: 10, content: dark ? "#48484A" : "#C7C7CC", style: { lineWidth: 1.5, dash: [4, 3] } })]} />
    : <RoundedRectangle cornerRadius={10} modifiers={[foregroundStyle(index >= 7 - (shown?.daysLeft ?? 0) ? `${primary}40` : dark ? "#2C2C2E" : "#EDEDF2")]} />;
  return (
    <VStack alignment="leading" spacing={8} modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: "topLeading" }), ...page]}>
      <HStack spacing={10}>
        {logo}
        {words}
        <Spacer minLength={4} />
        {shown?.fill && <Text modifiers={[font({ size: 14, weight: "semibold" }), foregroundStyle("#FFFFFF"), lineLimit(1), layoutPriority(1), padding({ horizontal: 16, vertical: 8 }), background(primary, shapes.capsule())]}>{shown.fill.label}</Text>}
      </HStack>
      <Spacer minLength={0} />
      {shown && shown.days.length > 0 && (
        <HStack spacing={6}>
          {shown.days.map((day, index) => (
            <VStack key={index} spacing={3} modifiers={[frame({ maxWidth: Infinity })]}>
              <Text modifiers={[font({ size: 11, weight: "semibold" }), foregroundStyle(muted)]}>{day}</Text>
              <ZStack modifiers={[frame({ height: 34 })]}>{box(index)}</ZStack>
            </VStack>
          ))}
        </HStack>
      )}
    </VStack>
  );
}

const nothing = { calendars: [], empty: "MediTime" };
// Their names are those of `app.config.js`.
export const intakes = createWidget<WidgetContent<IntakesWidget>, Choice>("Intakes", Intakes, nothing);
export const stock = createWidget<WidgetContent<StockWidget>, Choice>("Stock", Stock, nothing);
export const pillbox = createWidget<WidgetContent<PillboxWidget> & { logo?: string }, Choice>("Pillbox", PillboxToFill, nothing);
