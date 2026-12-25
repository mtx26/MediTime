import { type TimeOfDay, timesOfDay } from "@meditime/client";
import { BedDouble, CloudSun, type LucideIcon, Moon, Sun, Sunrise } from "lucide-react";

export type Moment = TimeOfDay;

const look: Record<Moment, { icon: LucideIcon; color: string }> = {
  morning: { icon: Sunrise, color: "text-morning" },
  noon: { icon: Sun, color: "text-noon" },
  afternoon: { icon: CloudSun, color: "text-afternoon" },
  evening: { icon: Moon, color: "text-evening" },
  bedtime: { icon: BedDouble, color: "text-bedtime" },
};
/** In the order of a day. A screen shows only those that have an intake. */
export const moments = timesOfDay.map((id) => ({ id, ...look[id] }));
