import { describe, expect, it } from "vitest";
import { canManageTask, canRespondToTask, isOpenTask, isOverdue, sortOpenTasks } from "@/lib/tasks";

const task = (id: string, status: string, due_date: string | null, created_at = "2026-11-25T00:00:00Z") => ({
  id,
  status,
  due_date,
  created_at,
});

describe("open responsibilities on Home", () => {
  it("keeps pending and in-progress tasks", () => {
    expect(isOpenTask(task("1", "pending", null))).toBe(true);
    expect(isOpenTask(task("2", "in_progress", null))).toBe(true);
  });
  it("drops completed tasks", () => {
    expect(isOpenTask(task("3", "completed", null))).toBe(false);
  });
  it("shows the soonest due date first and undated tasks last", () => {
    const sorted = sortOpenTasks([
      task("undated", "pending", null, "2026-11-24T00:00:00Z"),
      task("later", "pending", "2026-12-05"),
      task("soonest", "in_progress", "2026-11-26"),
    ]);
    expect(sorted.map((t) => t.id)).toEqual(["soonest", "later", "undated"]);
  });
  it("marks a past due date as overdue but not today's", () => {
    const today = new Date("2026-11-25T10:00:00");
    expect(isOverdue("2026-11-24", today)).toBe(true);
    expect(isOverdue("2026-11-25", today)).toBe(false);
    expect(isOverdue(null, today)).toBe(false);
  });
});

describe("shared task permissions", () => {
  const invited = { user_id: "owner", assignee_user_id: "recipient", recipient_status: "pending" };
  it("lets only the owner manage a task", () => {
    expect(canManageTask(invited, "owner")).toBe(true);
    expect(canManageTask(invited, "recipient")).toBe(false);
  });
  it("lets only the invited registered user respond while pending", () => {
    expect(canRespondToTask(invited, "recipient")).toBe(true);
    expect(canRespondToTask(invited, "owner")).toBe(false);
    expect(canRespondToTask(invited, "stranger")).toBe(false);
    expect(canRespondToTask({ ...invited, recipient_status: "accepted" }, "recipient")).toBe(false);
  });
});
