const hour = 3_600_000;

/** Sliding window per key (an account, an address), an hour unless told otherwise, kept in memory: one API process serves the application. */
export function limiter(limit: number, window = hour) {
  const calls = new Map<string, number[]>();
  let sweptAt = 0;
  const allow = (key: string, now = Date.now()) => {
    // Keys may be addresses typed by anyone: those that went quiet are forgotten.
    if (now - sweptAt >= window) {
      sweptAt = now;
      for (const [old, times] of calls) if (times.every((t) => now - t >= window)) calls.delete(old);
    }
    const recent = (calls.get(key) ?? []).filter((t) => now - t < window);
    if (recent.length >= limit) return false;
    calls.set(key, [...recent, now]);
    return true;
  };
  /** Gives back the last call of a key: it cost nothing in the end. */
  allow.release = (key: string) => { calls.set(key, (calls.get(key) ?? []).slice(0, -1)); };
  return allow;
}
