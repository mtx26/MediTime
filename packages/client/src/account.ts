/** How often a medicine that stays under its threshold is told again, in the order offered. */
export const lowStockRepeats = ["once", "daily", "weekly"] as const;

/** Days of the week as the server counts them: 1 is Monday. */
export const weekDayNumbers = [1, 2, 3, 4, 5, 6, 7] as const;
/** A Monday, to name the days of the week from. */
export const aMonday = "2024-01-01";

type Told = { timeZone: string | null; language: string | null };
/**
 * What the server cannot know and needs to send reminders: where the person's day is, told
 * once, and the language of the client they use, whenever it changes. Null when nothing is new.
 */
export function deviceSettings(known: Told | undefined, language: string) {
  if (!known) return null;
  const news = {
    ...(known.timeZone === null && { timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }),
    ...(known.language !== language && { language }),
  };
  return Object.keys(news).length > 0 ? news : null;
}
