import type { IntakesActivity, PillboxActivity } from "@meditime/client";
import { HStack, Image, RoundedRectangle, Spacer, Text, VStack, ZStack } from "@expo/ui/swift-ui";
import { activityBackgroundTint, background, font, foregroundStyle, frame, layoutPriority, lineLimit, minimumScaleFactor, padding, resizable, shapes, strokeBorder } from "@expo/ui/swift-ui/modifiers";
import { createLiveActivity, type LiveActivityEnvironment } from "expo-widgets";

/*
 * As in `layouts.ios.tsx`, each function is sent as text and runs outside the application: it may
 * only use what it receives. The Dynamic Island is always black, the banner follows the phone.
 */

function PillboxFilling(props: PillboxActivity & { logo?: string }, env: LiveActivityEnvironment) {
  "widget";
  const dark = env.colorScheme === "dark";
  const text = dark ? "#F5F5F7" : "#111111", muted = dark ? "#A1A1A6" : "#6E6E73", primary = "#0A84FF";
  const logo = (size: number) => <Image uiImage={props.logo} modifiers={[resizable(), frame({ width: size, height: size })]} />;
  const week = (count: string, letter: string, line: string) => (
    <HStack spacing={6}>
      {props.days.map((day, index) => (
        <VStack key={index} spacing={3} modifiers={[frame({ maxWidth: Infinity })]}>
          <Text modifiers={[font({ size: 11, weight: "semibold" }), foregroundStyle(letter)]}>{day.letter}</Text>
          <ZStack modifiers={[frame({ height: 32 })]}>
            {day.count
              ? <RoundedRectangle cornerRadius={10} modifiers={[foregroundStyle("#5E9BFF40")]} />
              : <RoundedRectangle cornerRadius={10} modifiers={[foregroundStyle("clear"), strokeBorder({ shape: "roundedRectangle", cornerRadius: 10, content: line, style: { lineWidth: 1.5, dash: [4, 3] } })]} />}
            {day.count && <Text modifiers={[font({ size: 15, weight: "bold" }), foregroundStyle(count), lineLimit(1), minimumScaleFactor(0.6)]}>{day.count}</Text>}
          </ZStack>
        </VStack>
      ))}
    </HStack>
  );
  const words = (title: string, second: string) => (
    <VStack alignment="leading" spacing={0}>
      <Text modifiers={[font({ size: 17, weight: "bold" }), foregroundStyle(title), lineLimit(1), minimumScaleFactor(0.8)]}>{props.title}</Text>
      <Text modifiers={[font({ size: 13.5 }), foregroundStyle(second), lineLimit(1)]}>{props.text}</Text>
    </VStack>
  );
  return {
    banner: (
      <VStack spacing={10} modifiers={[padding({ all: 16 }), activityBackgroundTint(dark ? "#1C1C1E" : "#FFFFFF")]}>
        <HStack spacing={11}>
          <Image uiImage={props.logo} modifiers={[resizable(), frame({ width: 23, height: 23 }), padding({ all: 8.5 }), background(`${primary}26`, shapes.roundedRectangle({ cornerRadius: 13 }))]} />
          {words(text, muted)}
          <Spacer minLength={4} />
          <Text modifiers={[font({ size: 15, weight: "bold" }), foregroundStyle(muted), lineLimit(1), layoutPriority(1)]}>{props.progress}</Text>
        </HStack>
        {week(text, muted, dark ? "#48484A" : "#C7C7CC")}
      </VStack>
    ),
    compactLeading: logo(19),
    compactTrailing: <Text modifiers={[font({ size: 14, weight: "bold" }), foregroundStyle(primary)]}>{props.short}</Text>,
    minimal: logo(17),
    expandedLeading: words("#FFFFFF", "#A1A1A6"),
    expandedTrailing: <Text modifiers={[font({ size: 15, weight: "bold" }), foregroundStyle("#A1A1A6"), lineLimit(1)]}>{props.progress}</Text>,
    expandedBottom: week("#FFFFFF", "#A1A1A6", "#48484A"),
  };
}

function IntakesNow(props: IntakesActivity, env: LiveActivityEnvironment) {
  "widget";
  const dark = env.colorScheme === "dark";
  const text = dark ? "#F5F5F7" : "#111111", muted = dark ? "#A1A1A6" : "#6E6E73";
  const color = { morning: "#FF453A", noon: "#30D158", afternoon: "#FF9F0A", evening: "#5E9BFF", bedtime: "#BF5AF2" }[props.id];
  const icon = ({ morning: "sunrise", noon: "sun.max", afternoon: "cloud.sun", evening: "moon", bedtime: "bed.double" } as const)[props.id];
  // The system cuts a banner at 160 points: three lines fit.
  const fits = props.lines.length <= 3 ? props.lines : props.lines.slice(0, 2);
  const list = (name: string, second: string) => (
    <VStack alignment="leading" spacing={4}>
      {fits.map((line, index) => (
        <HStack key={index} spacing={6}>
          <Text modifiers={[font({ size: 15 }), foregroundStyle(name), lineLimit(1)]}>{line.name}</Text>
          <Spacer minLength={4} />
          <Text modifiers={[font({ size: 14, weight: "bold" }), foregroundStyle(color), lineLimit(1), layoutPriority(1), padding({ horizontal: 8, vertical: 1 }), background(`${color}2E`, shapes.roundedRectangle({ cornerRadius: 7 }))]}>{line.quantity}</Text>
        </HStack>
      ))}
      {fits.length < props.lines.length && <Text modifiers={[font({ size: 14 }), foregroundStyle(second)]}>{`+${props.lines.length - fits.length}`}</Text>}
    </VStack>
  );
  const words = (title: string, second: string) => (
    <VStack alignment="leading" spacing={0}>
      <Text modifiers={[font({ size: 17, weight: "bold" }), foregroundStyle(title), lineLimit(1), minimumScaleFactor(0.8)]}>{props.title}</Text>
      <Text modifiers={[font({ size: 13.5 }), foregroundStyle(second), lineLimit(1)]}>{props.calendar}</Text>
    </VStack>
  );
  return {
    banner: (
      <VStack alignment="leading" spacing={9} modifiers={[padding({ horizontal: 16, vertical: 12 }), activityBackgroundTint(dark ? "#1C1C1E" : "#FFFFFF")]}>
        <HStack spacing={11}>
          <Image systemName={icon} size={19} color={color} modifiers={[frame({ width: 38, height: 38 }), background(`${color}26`, shapes.roundedRectangle({ cornerRadius: 12 }))]} />
          {words(text, muted)}
          <Spacer minLength={4} />
          <Text modifiers={[font({ size: 17, weight: "bold" }), foregroundStyle(text), layoutPriority(1)]}>{props.time}</Text>
        </HStack>
        {list(text, muted)}
      </VStack>
    ),
    compactLeading: <Image systemName={icon} size={15} color={color} />,
    compactTrailing: <Text modifiers={[font({ size: 14, weight: "bold" }), foregroundStyle(color)]}>{props.count}</Text>,
    minimal: <Image systemName={icon} size={13} color={color} />,
    expandedLeading: words("#FFFFFF", "#A1A1A6"),
    expandedTrailing: <Text modifiers={[font({ size: 17, weight: "bold" }), foregroundStyle("#FFFFFF")]}>{props.time}</Text>,
    expandedBottom: list("#FFFFFF", "#A1A1A6"),
  };
}

export const pillboxFilling = createLiveActivity<PillboxActivity & { logo?: string }>("PillboxFilling", PillboxFilling);
/** The server starts this one by this name: the application is closed when it is time. */
export const intakesNow = createLiveActivity<IntakesActivity>("IntakesNow", IntakesNow);
