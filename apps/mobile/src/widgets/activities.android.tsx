import type { PillboxActivity } from "@meditime/client";
import * as Notifications from "expo-notifications";
import i18n from "i18next";
import { useEffect } from "react";
import { pillboxFilling } from "./layouts.android";

const channel = "pillbox";
// A notification someone refuses in the settings of the phone is no failure.
const quietly = (work: Promise<unknown>) => void work.catch(() => undefined);
/** One after the other: a notification taken away must not come back from a post that started before. */
let last: Promise<unknown> = Promise.resolve();
const then = (work: () => Promise<unknown>) => { last = last.then(work, work); quietly(last); };

export const endActivities = () => then(() => pillboxFilling.cancelAll());
// The application was closed in the middle of a pillbox: that one is not being filled any more.
endActivities();

/** Android is not told of what is to be taken now. */
export const onActivityToken = () => () => undefined;

export function useFillingActivity(content: PillboxActivity, page: string) {
  const next = JSON.stringify(content);
  useEffect(() => then(async () => {
    const props = JSON.parse(next) as PillboxActivity;
    await Notifications.setNotificationChannelAsync(channel, { name: i18n.t("pillbox.title"), importance: Notifications.AndroidImportance.LOW });
    await pillboxFilling.post(props, { id: channel, channelId: channel, ongoing: true, url: `meditime:/${page}`, title: props.title, text: `${props.text}, ${props.progress}` });
  }), [next, page]);
  useEffect(() => endActivities, []);
}
