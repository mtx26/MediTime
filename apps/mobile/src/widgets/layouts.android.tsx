import type { IntakesWidget, PillboxActivity, PillboxWidget, StockWidget, WidgetContent } from "@meditime/client";
import { Box, Column, Image, LazyColumn, LinearProgressIndicator, Row, Spacer, Text } from "@expo/ui/jetpack-compose";
import { background, cornerRadius, fillMaxSize, fillMaxWidth, height, openURL, padding, paddingAll, size, width } from "@expo/ui/jetpack-compose/modifiers";
import { createCustomNotification, createWidget, type CustomNotificationEnvironment, type WidgetEnvironment } from "expo-widgets";

/*
 * As in `layouts.ios.tsx`, each function is sent as text and runs outside the application: it may
 * only use what it receives. Android has no programme of what to show later: a widget receives
 * the coming week and looks for now in it each time it is drawn (`plugins/widget-refresh.js`).
 * Nothing shares the room left between neighbours either: what stands at the end of a line is
 * laid over it.
 */
type Shown<T> = { entries?: { time: number; props: WidgetContent<T> }[]; /** Where each picture is. */ pictures?: Record<string, string> };

function Intakes({ entries = [], pictures }: Shown<IntakesWidget>, env: WidgetEnvironment) {
  "widget";
  const now = Date.now();
  const content = (entries.filter(({ time }) => time <= now).at(-1) ?? entries[0])?.props;
  const dark = env.colorScheme === "dark";
  const text = dark ? "#F5F5F7" : "#111111", muted = dark ? "#A1A1A6" : "#5F6368";
  const colors = dark
    ? { morning: "#FF453A", noon: "#30D158", afternoon: "#FF9F0A", evening: "#5E9BFF", bedtime: "#BF5AF2" }
    : { morning: "#D70015", noon: "#1B7F37", afternoon: "#B25000", evening: "#2563EB", bedtime: "#8944AB" };
  const shown = content?.calendars[0], next = shown?.next;
  const page = openURL(shown ? `meditime://calendar/${shown.id}` : "meditime://calendars");
  const card = [fillMaxSize(), background(dark ? "#1D2024" : "#F0F3F8"), cornerRadius(24), page, paddingAll(14)];
  if (!shown || !next) {
    return (
      <Column verticalArrangement="center" modifiers={card}>
        {shown && <Text color={muted} style={{ fontSize: 13 }} maxLines={1}>{shown.calendar}</Text>}
        <Text color={text} style={{ fontSize: 16, fontWeight: "bold" }} maxLines={4}>{shown?.empty ?? content?.empty ?? "MediTime"}</Text>
      </Column>
    );
  }
  const color = colors[next.id];
  return (
    <Column modifiers={card}>
      <Row verticalAlignment="center" modifiers={[fillMaxWidth()]}>
        {pictures?.[next.id] && <Image source={{ uri: pictures[next.id] }} tint={color} modifiers={[size(22, 22)]} />}
        <Spacer modifiers={[width(8)]} />
        <Column>
          <Text color={text} style={{ fontSize: 15, fontWeight: "bold" }} maxLines={1}>{next.title}</Text>
          <Text color={muted} style={{ fontSize: 12 }} maxLines={1}>{shown.calendar}</Text>
        </Column>
      </Row>
      <Spacer modifiers={[height(8)]} />
      <LazyColumn modifiers={[fillMaxSize()]}>
        {next.lines.map((line, index) => (
          <Box key={index} modifiers={[fillMaxWidth(), page, padding(0, 2, 0, 2)]}>
            <Text color={text} style={{ fontSize: 14 }} maxLines={1} modifiers={[fillMaxWidth(), padding(0, 0, 14 + line.quantity.length * 8, 0)]}>{line.name}</Text>
            <Text color={color} style={{ fontSize: 14, fontWeight: "bold", textAlign: "end" }} maxLines={1} modifiers={[fillMaxWidth()]}>{line.quantity}</Text>
          </Box>
        ))}
      </LazyColumn>
    </Column>
  );
}

function Stock({ entries = [], pictures }: Shown<StockWidget>, env: WidgetEnvironment) {
  "widget";
  const now = Date.now();
  const content = (entries.filter(({ time }) => time <= now).at(-1) ?? entries[0])?.props;
  const dark = env.colorScheme === "dark";
  const text = dark ? "#F5F5F7" : "#111111", muted = dark ? "#A1A1A6" : "#5F6368", orange = dark ? "#FF9F0A" : "#B25000";
  const shown = content?.calendars[0], first = shown?.first;
  const page = openURL(shown ? `meditime://calendar/${shown.id}/stock-alerts` : "meditime://calendars");
  return (
    <Box modifiers={[fillMaxSize(), background(dark ? "#1D2024" : "#F0F3F8"), cornerRadius(24), page, paddingAll(14)]}>
      {shown && (
        <Row verticalAlignment="center" modifiers={[fillMaxWidth()]}>
          {pictures?.bag && <Image source={{ uri: pictures.bag }} tint={orange} modifiers={[size(22, 22)]} />}
          <Spacer modifiers={[width(8)]} />
          <Column>
            <Text color={text} style={{ fontSize: 15, fontWeight: "bold" }} maxLines={1}>{shown.title}</Text>
            <Text color={muted} style={{ fontSize: 12 }} maxLines={1}>{shown.calendar}</Text>
          </Column>
        </Row>
      )}
      <Column verticalArrangement="bottom" modifiers={[fillMaxSize()]}>
        <Text color={text} style={{ fontSize: 16, fontWeight: "bold" }} maxLines={first ? 1 : 3}>{first?.name ?? shown?.empty ?? content?.empty ?? "MediTime"}</Text>
        {shown && first && <Text color={muted} style={{ fontSize: 13 }} maxLines={1}>{shown.count > 1 ? `${first.left}, +${shown.count - 1}` : first.left}</Text>}
        {first && <Spacer modifiers={[height(6)]} />}
        {first && <LinearProgressIndicator progress={first.share} color="#FF9F0A" trackColor={dark ? "#3A3A3C" : "#DADCE0"} modifiers={[fillMaxWidth(), height(6)]} />}
      </Column>
    </Box>
  );
}

function Pillbox({ entries = [], pictures }: Shown<PillboxWidget>, env: WidgetEnvironment) {
  "widget";
  const now = Date.now();
  const content = (entries.filter(({ time }) => time <= now).at(-1) ?? entries[0])?.props;
  const dark = env.colorScheme === "dark";
  const text = dark ? "#F5F5F7" : "#111111", muted = dark ? "#A1A1A6" : "#5F6368";
  const shown = content?.calendars[0], fill = shown?.fill;
  const page = openURL(fill ? `meditime:/${fill.page}` : shown ? `meditime://calendar/${shown.id}` : "meditime://calendars");
  return (
    <Box modifiers={[fillMaxSize(), background(dark ? "#1D2024" : "#F0F3F8"), cornerRadius(24), page, paddingAll(14)]}>
      {pictures?.logo && <Image source={{ uri: pictures.logo }} modifiers={[size(28, 28)]} />}
      {fill && (
        <Box contentAlignment="topEnd" modifiers={[fillMaxWidth()]}>
          <Text color="#FFFFFF" style={{ fontSize: 13, fontWeight: "bold" }} maxLines={1} modifiers={[background("#0B57D0"), cornerRadius(16), padding(12, 6, 12, 6)]}>{fill.label}</Text>
        </Box>
      )}
      <Column verticalArrangement="bottom" modifiers={[fillMaxSize()]}>
        <Text color={text} style={{ fontSize: 16, fontWeight: "bold" }} maxLines={2}>{shown?.title ?? content?.empty ?? "MediTime"}</Text>
        {shown && <Text color={muted} style={{ fontSize: 12 }} maxLines={1}>{shown.calendar}</Text>}
        {shown?.detail && <Text color={muted} style={{ fontSize: 12 }} maxLines={1}>{shown.detail}</Text>}
      </Column>
    </Box>
  );
}

function PillboxFilling(props: PillboxActivity, env: CustomNotificationEnvironment) {
  "widget";
  const dark = env.colorScheme === "dark";
  const text = dark ? "#F5F5F7" : "#111111", muted = dark ? "#A1A1A6" : "#5F6368";
  const words = (
    <Box modifiers={[fillMaxWidth()]}>
      <Column modifiers={[fillMaxWidth(), padding(0, 0, 72, 0)]}>
        <Text color={text} style={{ fontSize: 15, fontWeight: "bold" }} maxLines={1}>{props.title}</Text>
        <Text color={muted} style={{ fontSize: 13 }} maxLines={1}>{props.text}</Text>
      </Column>
      <Text color={muted} style={{ fontSize: 13, fontWeight: "bold", textAlign: "end" }} maxLines={1} modifiers={[fillMaxWidth()]}>{props.progress}</Text>
    </Box>
  );
  return {
    collapsed: words,
    expanded: (
      <Column modifiers={[fillMaxWidth()]}>
        {words}
        <Spacer modifiers={[height(8)]} />
        <Row>
          {props.days.map((day, index) => (
            <Column key={index} horizontalAlignment="center" modifiers={[padding(0, 0, 5, 0)]}>
              <Text color={muted} style={{ fontSize: 11 }}>{day.letter}</Text>
              <Box contentAlignment="center" modifiers={[size(36, 32), background(day.count ? (dark ? "#24406E" : "#D3E3FD") : dark ? "#303134" : "#ECEEF1"), cornerRadius(9)]}>
                <Text color={text} style={{ fontSize: 14, fontWeight: "bold" }} maxLines={1}>{day.count ?? ""}</Text>
              </Box>
            </Column>
          ))}
        </Row>
      </Column>
    ),
  };
}

export const intakes = createWidget<Shown<IntakesWidget>>("Intakes", Intakes);
export const stock = createWidget<Shown<StockWidget>>("Stock", Stock);
export const pillbox = createWidget<Shown<PillboxWidget>>("Pillbox", Pillbox);
export const pillboxFilling = createCustomNotification<PillboxActivity>("PillboxFilling", PillboxFilling);
