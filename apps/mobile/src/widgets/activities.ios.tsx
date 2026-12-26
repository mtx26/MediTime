import type { PillboxActivity } from "@meditime/client";
import type { LiveActivity } from "expo-widgets";
import { useEffect, useRef } from "react";
import { intakesNow, pillboxFilling } from "./activity-layouts.ios";
import { logo } from "./widgets.ios";

type Content = PillboxActivity & { logo?: string };
// An activity that is already gone, or that someone refuses in the settings of the phone, is no failure.
const quietly = (work: Promise<unknown>) => void work.catch(() => undefined);
const end = (activities: Pick<LiveActivity, "end">[]) => { for (const activity of activities) quietly(activity.end("immediate")); };

// The application was closed in the middle of a pillbox: that one is not being filled any more.
try { end(pillboxFilling.getInstances()); } catch { /* Live Activities do not exist before iOS 16.2. */ }

export function endActivities() {
  try { end(pillboxFilling.getInstances()); end(intakesNow.getInstances()); } catch { /* As above. */ }
}

export function useFillingActivity(content: PillboxActivity, page: string) {
  const activity = useRef<LiveActivity<Content>>(undefined);
  const wanted = useRef(true);
  // What is missing is left out: the phone cannot keep `undefined`.
  const next = JSON.stringify(content);
  useEffect(() => {
    let current = true;
    quietly((async () => {
      const props = { ...(JSON.parse(next) as PillboxActivity), logo: await logo };
      // Moved on, or left, meanwhile.
      if (!current || !wanted.current) return;
      if (activity.current) await activity.current.update(props);
      else activity.current = pillboxFilling.start(props, `meditime:/${page}`);
    })());
    return () => { current = false; };
  }, [next, page]);
  useEffect(() => {
    wanted.current = true;
    return () => { wanted.current = false; if (activity.current) end([activity.current]); activity.current = undefined; };
  }, []);
}
