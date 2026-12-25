import { Bed, CloudSun, Moon, Sun, Sunrise } from "lucide-react-native";

/** In the order of a day. Their ids are also the names of their texts and of their colours. */
export const moments = [
  { id: "morning", icon: Sunrise },
  { id: "noon", icon: Sun },
  { id: "afternoon", icon: CloudSun },
  { id: "evening", icon: Moon },
  { id: "bedtime", icon: Bed },
] as const;
