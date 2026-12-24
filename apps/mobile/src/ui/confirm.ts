import { Alert, Platform } from "react-native";

type Question = { title: string; text: string; yes: string; no: string; danger?: boolean; onYes: () => void };

/** Asks before something that matters, with the system's own dialog. */
export function confirm({ title, text, yes, no, danger = true, onYes }: Question) {
  if (Platform.OS === "web") {
    if (window.confirm(`${title}\n\n${text}`)) onYes();
    return;
  }
  Alert.alert(title, text, [
    { text: no, style: "cancel" },
    { text: yes, style: danger ? "destructive" : "default", onPress: onYes },
  ], { cancelable: true });
}
