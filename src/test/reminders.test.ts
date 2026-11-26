import { describe, expect, it } from "vitest";
import { isDueReminder, kolkataInputToIso, nextUpcomingReminder, reminderBucket, toKolkataInput } from "@/lib/reminders";

const reminder = (id: string, due_at: string | null, overrides = {}) => ({
  id, title: id, due_at, done: false, dismissed_at: null, ...overrides,
});

describe("smart reminder rules", () => {
  const now = new Date("2026-11-25T12:00:00.000Z");
  it("keeps future reminders upcoming", () => {
    expect(reminderBucket(reminder("future", "2026-11-25T12:05:00.000Z"), now)).toBe("upcoming");
  });
  it("marks an unfinished past reminder missed", () => {
    expect(reminderBucket(reminder("past", "2026-11-25T11:59:00.000Z"), now)).toBe("missed");
  });
  it("keeps completed reminders out of missed", () => {
    expect(reminderBucket(reminder("done", "2026-11-25T11:59:00.000Z", { done: true }), now)).toBe("completed");
  });
  it("puts dismissed reminders with missed rather than upcoming", () => {
    expect(reminderBucket(reminder("dismissed", "2026-11-26T11:59:00.000Z", { dismissed_at: "2026-11-25T11:00:00Z" }), now)).toBe("missed");
  });
  it("chooses the soonest upcoming reminder for Home", () => {
    const next = nextUpcomingReminder([
      reminder("later", "2026-11-26T01:30:00.000Z"),
      reminder("soon", "2026-11-25T13:00:00.000Z"),
      reminder("missed", "2026-11-25T11:00:00.000Z"),
    ], now);
    expect(next?.id).toBe("soon");
  });
});

describe("Asia/Kolkata reminder times", () => {
  it("stores a 7 AM India alarm at 1:30 AM UTC", () => {
    expect(kolkataInputToIso("2026-11-26T07:00")).toBe("2026-11-26T01:30:00.000Z");
  });
  it("round-trips the exact local hour and minute for editing", () => {
    expect(toKolkataInput("2026-11-26T01:30:00.000Z")).toBe("2026-11-26T07:00");
  });
  it("does not sound before the exact time and sounds at the due instant", () => {
    const reminder = { id: "exact", title: "Exact", due_at: "2026-11-26T01:30:00.000Z", done: false, dismissed_at: null };
    expect(isDueReminder(reminder, new Date("2026-11-26T01:29:59.999Z"))).toBe(false);
    expect(isDueReminder(reminder, new Date("2026-11-26T01:30:00.000Z"))).toBe(true);
  });
});
