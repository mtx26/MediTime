import { addDays, createFormat, defaultMomentTimes, errorStatus, intakesTimeline, pillboxTimeline, stockTimeline, today, weekDays, widgetContent } from "@meditime/client";
import * as BackgroundTask from "expo-background-task";
import * as TaskManager from "expo-task-manager";
import i18n from "i18next";
import { useEffect } from "react";
import { Platform } from "react-native";
import { queries, queryClient } from "../client";
import { languageReady } from "../i18n";
import { endActivities } from "./activities";
import { showWidgets } from "./widgets";

const native = Platform.OS !== "web";
const task = "widgets";
/** What was last given: the system counts how often a widget is drawn again. */
let shown = "";

/** Raised when the widgets are emptied: what was being read for the account before must not come back after. */
let turn = 0;

async function show(...given: Parameters<typeof showWidgets>) {
  const next = JSON.stringify(given);
  if (next === shown) return;
  await showWidgets(...given);
  shown = next;
}

const t = (key: string, values?: Record<string, unknown>) => i18n.t(key, values ?? {});

/** Gives the widgets the coming week. `fresh`: asks the server again even for what is known. */
async function read(fresh: boolean) {
  const mine = turn;
  const age = { staleTime: fresh ? 0 : Infinity };
  await languageReady;
  const [calendars, settings] = await Promise.all([queryClient.fetchQuery({ ...queries.calendars(), ...age }), queryClient.fetchQuery({ ...queries.settings(), ...age })]);
  const format = createFormat(t, i18n.language);
  const nextWeek = addDays(weekDays(today())[0], 7);
  const all = await Promise.all(calendars.map(async (calendar) => {
    const byPillbox = calendar.stockDecrement === "pillbox";
    const [medicines, current, next] = await Promise.all([
      queryClient.fetchQuery({ ...queries.medicines(calendar.id), ...age }),
      byPillbox ? queryClient.fetchQuery({ ...queries.pillbox(calendar.id, today()), ...age }) : undefined,
      byPillbox && calendar.role !== "viewer" ? queryClient.fetchQuery({ ...queries.pillbox(calendar.id, nextWeek), ...age }) : undefined,
    ]);
    return { id: calendar.id, calendar, medicines, current, next };
  }));
  const pillboxes = all.flatMap(({ id, calendar, current, next }) => (current && next ? [{ id, calendar, entries: pillboxTimeline(calendar, current, next, t, format) }] : []));
  const content = <T extends object>(entries: Parameters<typeof widgetContent<T>>[0]) => widgetContent(entries, t);
  // Kept by a widget nobody chose a calendar for.
  const choicesOf = (among: { id: string; calendar: { name: string } }[]) => [{ name: t("widgets.first"), value: "first" }, ...among.map(({ id, calendar }) => ({ name: calendar.name, value: id }))];
  if (mine !== turn) return;
  await show({
    intakes: content(all.map(({ id, calendar, medicines }) => ({ id, entries: intakesTimeline(calendar, medicines, settings.momentTimes ?? defaultMomentTimes, t, format, settings.hideNames) }))),
    stock: content(all.map(({ id, calendar, medicines, current }) => ({ id, entries: stockTimeline(calendar, medicines, current, t, format, settings.hideNames) }))),
    pillbox: content(pillboxes),
  }, { all: choicesOf(all), pillbox: choicesOf(pillboxes) });
}

/** Nothing of an account stays on the home screen once it is signed out. */
export async function clearWidgets() {
  turn++;
  endActivities();
  if (native) await show({ intakes: widgetContent([], t), stock: widgetContent([], t), pillbox: widgetContent([], t) }, { all: [], pillbox: [] });
}

/** Without a network the widgets keep what they show; without a session, ended from another device, they are emptied. */
async function refresh(fresh = false) {
  try { await read(fresh); } catch (error) {
    if (errorStatus(error) === 401) await clearWidgets();
    else throw error;
  }
}

// Someone else may change a treatment while this phone is not opened: the system runs this from time to time.
if (native) TaskManager.defineTask(task, async () => {
  try { await refresh(true); return BackgroundTask.BackgroundTaskResult.Success; } catch { return BackgroundTask.BackgroundTaskResult.Failed; }
});

/** Keeps the widgets as the application is: they follow what it reads and what is changed in it. */
export function useWidgets() {
  useEffect(() => {
    if (!native) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Several answers come together.
    const later = () => { clearTimeout(timer); timer = setTimeout(() => void refresh().catch(() => undefined), 1000); };
    later();
    const stop = queryClient.getQueryCache().subscribe((event) => { if (event.type === "updated" && (event.action.type === "success" || event.action.type === "invalidate")) later(); });
    i18n.on("languageChanged", later);
    void BackgroundTask.registerTaskAsync(task, { minimumInterval: 180 }).catch(() => undefined);
    return () => { clearTimeout(timer); stop(); i18n.off("languageChanged", later); void BackgroundTask.unregisterTaskAsync(task).catch(() => undefined); };
  }, []);
}
