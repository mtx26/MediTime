/** Page asked for before signing in. Only a path of this site: a link must not send people elsewhere. */
export function nextPath(search: string): string | null {
  const next = new URLSearchParams(search).get("next");
  return next?.startsWith("/") && new URL(next, location.origin).origin === location.origin ? next : null;
}
