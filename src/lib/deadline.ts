// No Node imports here, so the browser can use it too.
export const DEADLINE = Date.UTC(2027, 2, 15);

// "under 100 days" lands harder than "98 days", so the deadline is always told as the next round mark.
export function within(days: number): string {
  if (days <= 0) return "now";
  if (days === 1) return "1 day";
  if (days <= 7) return `${days} days`;
  for (const [limit, label] of [[14, "2 weeks"], [21, "3 weeks"], [30, "a month"], [60, "2 months"], [100, "100 days"], [182, "6 months"]] as const)
    if (days < limit) return `under ${label}`;
  return `${days} days`;
}

export function daysLeft(now = Date.now()): number {
  return Math.max(0, Math.ceil((DEADLINE - now) / 86_400_000));
}
