/** Sliding one-hour window per user, kept in memory: one API process serves the application. */
export function hourlyLimiter(limit: number) {
  const calls = new Map<string, number[]>();
  return (userId: string, now = Date.now()) => {
    const recent = (calls.get(userId) ?? []).filter((t) => now - t < 3_600_000);
    if (recent.length >= limit) return false;
    calls.set(userId, [...recent, now]);
    return true;
  };
}
