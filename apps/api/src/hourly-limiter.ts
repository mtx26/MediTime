/** Sliding one-hour window per key (an account, an address), kept in memory: one API process serves the application. */
export function hourlyLimiter(limit: number) {
  const calls = new Map<string, number[]>();
  return (key: string, now = Date.now()) => {
    const recent = (calls.get(key) ?? []).filter((t) => now - t < 3_600_000);
    if (recent.length >= limit) return false;
    calls.set(key, [...recent, now]);
    return true;
  };
}
