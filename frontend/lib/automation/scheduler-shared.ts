/**
 * Shared scheduler helpers — safe for both client and server. The full
 * scheduler engine lives in `./scheduler.ts` (server-only) and re-exports
 * these to avoid duplicating logic.
 */

export type Recurrence = "one_time" | "daily" | "weekly" | "monthly";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function describeRecurrence(p: {
  recurrence: string;
  recurrence_days?: number[] | null;
  recurrence_end?: string | null;
  timezone?: string | null;
}): string {
  if (p.recurrence === "one_time") return "One time";
  if (p.recurrence === "daily") return "Daily";
  if (p.recurrence === "weekly") {
    const days = (p.recurrence_days ?? [])
      .map((d) => DAYS[d] ?? "")
      .filter(Boolean);
    return `Weekly${days.length ? ` · ${days.join(", ")}` : ""}`;
  }
  if (p.recurrence === "monthly") return "Monthly";
  return p.recurrence;
}

export function nextRunAt(
  recurrence: Recurrence,
  base: Date,
  recurrenceDays: number[] = [],
): Date | null {
  const d = new Date(base.getTime());
  switch (recurrence) {
    case "one_time":
      return null;
    case "daily":
      d.setUTCDate(d.getUTCDate() + 1);
      return d;
    case "weekly": {
      if (recurrenceDays.length === 0) {
        d.setUTCDate(d.getUTCDate() + 7);
        return d;
      }
      for (let i = 1; i <= 7; i++) {
        const probe = new Date(d.getTime() + i * 86_400_000);
        if (recurrenceDays.includes(probe.getUTCDay())) return probe;
      }
      d.setUTCDate(d.getUTCDate() + 7);
      return d;
    }
    case "monthly": {
      const day = d.getUTCDate();
      d.setUTCMonth(d.getUTCMonth() + 1);
      const last = new Date(
        Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0),
      ).getUTCDate();
      d.setUTCDate(Math.min(day, last));
      return d;
    }
  }
}
