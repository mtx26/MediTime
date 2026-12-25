/**
 * Addresses of the web client open the same page here: only their language is dropped
 * (`https://…/fr/calendar/1/boxes` is `/calendar/1/boxes`). E-mails of the previous
 * version named shared calendars differently.
 */
export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  try {
    if (!/^https?:/.test(path)) return path;
    const { pathname, search } = new URL(path);
    const page = pathname.replace(/^\/[a-z]{2}(?=\/|$)/, "").replace(/^\/shared-user-calendar\//, "/calendar/").replace(/\/ics-tokens$/, "/agenda").replace(/\/missed-intakes\/days$/, "/missed-days")
      .replace(/^\/settings\/(reminders|appearance)$/, "/settings").replace(/^\/settings\/security$/, "/settings/linked");
    return `${page || "/"}${search}`;
  } catch {
    return "/";
  }
}
