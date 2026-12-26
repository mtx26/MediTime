const hour = 3_600_000;

/** Sliding window per key (an account, an address), an hour unless told otherwise, kept in memory: one API process serves the application. */
export function limiter(limit: number, window = hour) {
  const calls = new Map<string, number[]>();
  return (key: string, now = Date.now()) => {
    const recent = (calls.get(key) ?? []).filter((t) => now - t < window);
    if (recent.length >= limit) return false;
    calls.set(key, [...recent, now]);
    return true;
  };
}
