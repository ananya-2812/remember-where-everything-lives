import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";

/** Statuses that still need doing — completed tasks are not "open". */
export const OPEN_STATUSES = ["pending", "in_progress"] as const;

export type OpenTask = {
  id: string;
  title: string;
  assignee: string;
  previous_assignee: string | null;
  due_date: string | null;
  status: string;
  created_at: string;
  user_id: string;
  recipient_status: string;
};

export const TASK_STATUS: Record<string, { label: string; cls: string; dot: string }> = {
  pending: { label: "Pending", cls: "bg-warning/25 text-foreground", dot: "bg-warning" },
  in_progress: { label: "In progress", cls: "bg-secondary text-secondary-foreground", dot: "bg-secondary" },
  completed: { label: "Completed", cls: "bg-success/20 text-foreground", dot: "bg-success" },
};

export function isOpenTask(task: { status: string }): boolean {
  return (OPEN_STATUSES as readonly string[]).includes(task.status);
}

export function canManageTask(task: { user_id: string }, userId: string): boolean {
  return task.user_id === userId;
}

export function canRespondToTask(task: { user_id: string; assignee_user_id: string | null; recipient_status: string }, userId: string): boolean {
  return task.user_id !== userId && task.assignee_user_id === userId && task.recipient_status === "pending";
}

/** Soonest due date first; undated tasks last, newest first. */
export function sortOpenTasks<T extends { due_date: string | null; created_at: string }>(tasks: T[]): T[] {
  return [...tasks].sort((a, b) => {
    if (a.due_date && b.due_date) return a.due_date.localeCompare(b.due_date);
    if (a.due_date) return -1;
    if (b.due_date) return 1;
    return b.created_at.localeCompare(a.created_at);
  });
}

/** True when a date-only string ("YYYY-MM-DD") is before `today`. */
export function isOverdue(dueDate: string | null, today: Date = new Date()): boolean {
  if (!dueDate) return false;
  const due = new Date(`${dueDate}T23:59:59`);
  return due.getTime() < today.getTime();
}

/** Pending + in-progress tasks for the signed-in user, soonest due first. */
export function useOpenTasks() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["tasks", "open"],
    enabled: Boolean(user),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tasks")
        .select("*")
        .in("status", [...OPEN_STATUSES])
        .order("created_at", { ascending: false });
      if (error) throw error;
      return sortOpenTasks(((data ?? []) as OpenTask[]).filter((task) => task.user_id === user!.id || task.recipient_status !== "rejected"));
    },
  });
}
