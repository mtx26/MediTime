import { Moon, Sun, Sunrise } from "lucide-react";

export const moments = [
  { id: "morning", icon: Sunrise, color: "text-morning" },
  { id: "noon", icon: Sun, color: "text-noon" },
  { id: "evening", icon: Moon, color: "text-evening" },
] as const;
export type Moment = (typeof moments)[number]["id"];
