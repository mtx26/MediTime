import { useRef } from "react";
import { Platform } from "react-native";

/** Runs a choice made in a window once it is closed: an iPhone shows nothing new over one that is still closing. */
export function useAfterClose(onClose: () => void) {
  const chosen = useRef<(() => void) | null>(null);
  const run = () => { const action = chosen.current; chosen.current = null; action?.(); };
  return {
    choose: (action: () => void) => {
      chosen.current = action;
      onClose();
      if (Platform.OS !== "ios") run();
    },
    /** For the `Modal`. */
    onDismiss: Platform.OS === "ios" ? run : undefined,
  };
}
