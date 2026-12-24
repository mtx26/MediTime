import { Moon, Sun, Sunrise } from "lucide-react-native";

/** Their ids are also the names of their texts and of their colours. */
export const moments = [
  { id: "morning", icon: Sunrise },
  { id: "noon", icon: Sun },
  { id: "evening", icon: Moon },
] as const;
