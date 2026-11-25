export const INDIA_TIME_ZONE = "Asia/Kolkata";

export type ReminderState = {
  id: string;
  title: string;
  due_at: string | null;
  done: boolean;
  dismissed_at: string | null;
};

export type ReminderBucket = "upcoming" | "completed" | "missed";

export function reminderBucket(reminder: ReminderState, now: Date = new Date()): ReminderBucket {
  if (reminder.done) return "completed";
  if (reminder.dismissed_at) return "missed";
  if (reminder.due_at && new Date(reminder.due_at).getTime() < now.getTime()) return "missed";
  return "upcoming";
}

export function isDueReminder(reminder: ReminderState, now: Date = new Date()): boolean {
  return !reminder.done && !reminder.dismissed_at && Boolean(reminder.due_at) && new Date(reminder.due_at!).getTime() <= now.getTime();
}

export function nextUpcomingReminder<T extends ReminderState>(reminders: T[], now: Date = new Date()): T | null {
  return reminders
    .filter((r) => r.due_at && reminderBucket(r, now) === "upcoming")
    .sort((a, b) => new Date(a.due_at!).getTime() - new Date(b.due_at!).getTime())[0] ?? null;
}

export function formatReminderTime(iso: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: INDIA_TIME_ZONE,
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(new Date(iso));
}

/** Value for a datetime-local input, always shown in India Standard Time. */
export function toKolkataInput(iso: string | null): string {
  if (!iso) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: INDIA_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(iso));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}

/** Convert an India-local datetime-local value to a persistent UTC timestamp. */
export function kolkataInputToIso(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) throw new Error("Enter a valid date and time");
  const [, y, mo, d, h, mi] = match;
  const utc = Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi));
  const indiaOffsetMinutes = 5 * 60 + 30;
  return new Date(utc - indiaOffsetMinutes * 60_000).toISOString();
}

export function reminderAlertKey(id: string, dueAt: string): string {
  return `liferelay-reminder-alert-${id}-${dueAt}`;
}
