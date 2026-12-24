/** Stands for the native modules, which only exist on a phone. */
const subscription = { remove: () => undefined };
export const AppState = { addEventListener: () => subscription };
export const Platform = { OS: "ios" };
export const createURL = (path: string) => `meditime://${path}`;
export const addNetworkStateListener = () => subscription;
export default {};
