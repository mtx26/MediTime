import type { PillboxActivity } from "@meditime/client";

/** Shows on a locked iPhone, and in its Dynamic Island, the medicine being put in the pillbox. Elsewhere: nothing. */
export const useFillingActivity: (content: PillboxActivity, page: string) => void = () => undefined;
/** Nothing of an account stays on the lock screen once it is signed out. */
export const endActivities: () => void = () => undefined;
