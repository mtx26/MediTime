import { createContext, useContext, useEffect, useMemo, useState, createElement, type ReactNode } from "react";
import { Appearance, Platform, useColorScheme } from "react-native";
import { storage } from "./storage";

/** Which system to look like. In a browser (development only), `localStorage.look = "android"` shows the other one. */
export const isIos = Platform.select({ ios: true, android: false, default: globalThis.localStorage?.getItem("look") !== "android" });

type Tone = { background: string; text: string };
export type Colors = {
  background: string; card: string; text: string; muted: string; separator: string;
  primary: string; onPrimary: string;
  /** Second-rank buttons, tiles and highlighted cards. */
  soft: Tone;
  warning: Tone; good: Tone; danger: Tone; neutral: Tone;
  morning: string; noon: string; afternoon: string; evening: string; bedtime: string;
  /** Track of bars, segments and steppers. */
  track: string; segment: string; segmentOn: string; field: string; outline: string; switchOff: string; low: string;
  glass: string; glassBorder: string; selectedTab: string; tab: string;
  /** What stands for a text, a button or a mark that is still to come: seen on a card and on the page. */
  bar: string;
};

const ios: Record<"light" | "dark", Colors> = {
  light: {
    background: "#F2F2F7", card: "#FFFFFF", text: "#111111", muted: "#6E6E73", separator: "rgba(60,60,67,0.16)",
    primary: "#007AFF", onPrimary: "#FFFFFF",
    soft: { background: "#E9F2FF", text: "#007AFF" },
    warning: { background: "#FFF4D6", text: "#7A4200" }, good: { background: "#EAF8EE", text: "#1E7B34" },
    danger: { background: "#FFF1F0", text: "#C4231A" }, neutral: { background: "#F2F2F7", text: "#6E6E73" },
    morning: "#FF3B30", noon: "#34C759", afternoon: "#FF9500", evening: "#5E9BFF", bedtime: "#AF52DE",
    track: "#E9E9EE", segment: "#E3E3E9", segmentOn: "#FFFFFF", field: "#FFFFFF", outline: "#9A9AA2", switchOff: "#D5D5DA", low: "#FF9F0A",
    glass: "rgba(255,255,255,0.86)", glassBorder: "rgba(255,255,255,0.75)", selectedTab: "rgba(0,122,255,0.12)", tab: "#3A3A3C", bar: "#DDDDE3",
  },
  dark: {
    background: "#000000", card: "#1C1C1E", text: "#F5F5F7", muted: "#A1A1A6", separator: "rgba(120,120,128,0.36)",
    primary: "#0A84FF", onPrimary: "#FFFFFF",
    soft: { background: "#0B2942", text: "#64B5FF" },
    warning: { background: "#3A2A08", text: "#FFD166" }, good: { background: "#0F2F18", text: "#6EDC8C" },
    danger: { background: "#3A1010", text: "#FF6961" }, neutral: { background: "#2C2C2E", text: "#A1A1A6" },
    morning: "#FF453A", noon: "#30D158", afternoon: "#FF9F0A", evening: "#5E9BFF", bedtime: "#BF5AF2",
    track: "#2C2C2E", segment: "#2C2C2E", segmentOn: "#636366", field: "#1C1C1E", outline: "#7C7C82", switchOff: "#39393D", low: "#FF9F0A",
    glass: "rgba(44,44,46,0.9)", glassBorder: "rgba(255,255,255,0.14)", selectedTab: "rgba(10,132,255,0.24)", tab: "#D1D1D6", bar: "#39393D",
  },
};

const android: Record<"light" | "dark", Colors> = {
  light: {
    background: "#F8FAFD", card: "#F0F4F9", text: "#1F1F1F", muted: "#444746", separator: "#DDE3EA",
    primary: "#0B57D0", onPrimary: "#FFFFFF",
    soft: { background: "#D3E3FD", text: "#041E49" },
    warning: { background: "#FFDFA6", text: "#5C3D00" }, good: { background: "#C9EFD2", text: "#0B4F20" },
    danger: { background: "#F9DEDC", text: "#8C1D18" }, neutral: { background: "#E3E9F1", text: "#444746" },
    morning: "#C5221F", noon: "#188038", afternoon: "#B06000", evening: "#1A73E8", bedtime: "#8430CE",
    track: "#D9E2EE", segment: "transparent", segmentOn: "transparent", field: "#E3E9F1", outline: "#747775", switchOff: "#E1E7EF", low: "#E37400",
    glass: "transparent", glassBorder: "#747775", selectedTab: "#D3E3FD", tab: "#444746", bar: "#D5DDE8",
  },
  dark: {
    background: "#111318", card: "#1D2026", text: "#E3E3E8", muted: "#C4C6D0", separator: "#33363D",
    primary: "#A8C7FA", onPrimary: "#062E6F",
    soft: { background: "#1F3F73", text: "#D7E3FF" },
    warning: { background: "#4A3300", text: "#FFDFA6" }, good: { background: "#0F3D1E", text: "#A8E5B8" },
    danger: { background: "#5C1A16", text: "#F2B8B5" }, neutral: { background: "#33363D", text: "#C4C6D0" },
    morning: "#FF8A80", noon: "#7DD694", afternoon: "#FFB95C", evening: "#8AB4F8", bedtime: "#D7AEFB",
    track: "#33363D", segment: "transparent", segmentOn: "transparent", field: "#2A2D34", outline: "#8E9099", switchOff: "#33363D", low: "#FFB74D",
    glass: "transparent", glassBorder: "#8E9099", selectedTab: "#1F3F73", tab: "#C4C6D0", bar: "#33363D",
  },
};

/** Sizes that differ from one system to the other. */
export const shape = isIos
  ? { radius: 22, buttonHeight: 50, buttonText: 17, title: 17, text: 14, medium: "500", semibold: "600", bold: "700" } as const
  : { radius: 16, buttonHeight: 48, buttonText: 14, title: 16, text: 14, medium: "400", semibold: "500", bold: "400" } as const;

export const appearances = ["system", "light", "dark"] as const;
export type Appearances = (typeof appearances)[number];

type ThemeValue = {
  colors: Colors; dark: boolean; appearance: Appearances; choose: (appearance: Appearances) => void;
  /** In a skeleton: the theme of what is around it. */
  around?: ThemeValue;
};
export const Theme = createContext<ThemeValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [appearance, setAppearance] = useState<Appearances>("system");
  useEffect(() => {
    storage.get("appearance").then((saved) => {
      const known = appearances.find((name) => name === saved);
      if (known) setAppearance(known);
    }, () => undefined);
  }, []);
  // The keyboard, the alerts and the tab bar belong to the system: they follow too.
  useEffect(() => { if (Platform.OS !== "web") Appearance.setColorScheme(appearance === "system" ? "auto" : appearance); }, [appearance]);
  const dark = (appearance === "system" ? system : appearance) === "dark";
  const value = useMemo(() => ({
    colors: (isIos ? ios : android)[dark ? "dark" : "light"],
    dark,
    appearance,
    choose: (next: Appearances) => { setAppearance(next); void storage.set("appearance", next); },
  }), [dark, appearance]);
  return createElement(Theme.Provider, { value }, children);
}

export function useTheme() {
  const theme = useContext(Theme);
  if (!theme) throw new Error("useTheme is used outside ThemeProvider");
  return theme;
}
export const useColors = () => useTheme().colors;
