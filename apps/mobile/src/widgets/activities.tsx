import type { PillboxActivity } from "@meditime/client";

/** Shows on a locked iPhone, and in its Dynamic Island, the medicine being put in the pillbox. Elsewhere: nothing. */
export const useFillingActivity: (content: PillboxActivity, page: string) => void = () => undefined;
/** Apple's address of this iPhone for what the server shows on it, now and each time it changes. */
export const onActivityToken: (listener: (token: string) => void) => () => void = () => () => undefined;
/** Nothing of an account stays on the lock screen once it is signed out. */
export const endActivities: () => void = () => undefined;
