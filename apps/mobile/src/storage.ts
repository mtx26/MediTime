import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

/** Small values kept on the phone. The browser build, for development, has no secure store. */
export const storage = Platform.OS === "web"
  ? {
      get: async (key: string) => localStorage.getItem(key),
      set: async (key: string, value: string) => localStorage.setItem(key, value),
      remove: async (key: string) => localStorage.removeItem(key),
    }
  : {
      get: (key: string) => SecureStore.getItemAsync(key),
      set: (key: string, value: string) => SecureStore.setItemAsync(key, value),
      remove: (key: string) => SecureStore.deleteItemAsync(key),
    };
