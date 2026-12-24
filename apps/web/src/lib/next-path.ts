/** Page asked for before signing in. Only a path of this site: a link must not send people elsewhere. */
export function nextPath(search: string): string | null {
  const next = new URLSearchParams(search).get("next");
  return next?.startsWith("/") && new URL(next, location.origin).origin === location.origin ? next : null;
}

/** A day given in the address, if it is one. */
export const dayIn = (text: string | null) => (text && /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(text)) ? text : null);
