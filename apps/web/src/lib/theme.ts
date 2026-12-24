import { useSyncExternalStore } from "react";

export const themes = ["auto", "light", "dark"] as const;
export type Theme = (typeof themes)[number];

const system = window.matchMedia("(prefers-color-scheme: dark)");
const listeners = new Set<() => void>();
const saved = (): Theme => themes.find((theme) => theme === localStorage.getItem("theme")) ?? "auto";
const apply = () => document.documentElement.classList.toggle("dark", saved() === "dark" || (saved() === "auto" && system.matches));

/** Applies the choice made on this device, and follows the system when there is none. */
export function startTheme() {
  apply();
  system.addEventListener("change", apply);
}

export function useTheme() {
  const theme = useSyncExternalStore((notify) => { listeners.add(notify); return () => listeners.delete(notify); }, saved);
  const setTheme = (next: Theme) => {
    localStorage.setItem("theme", next);
    apply();
    listeners.forEach((notify) => notify());
  };
  return [theme, setTheme] as const;
}
