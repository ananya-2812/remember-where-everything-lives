import { supabase } from "@/integrations/supabase/client";
import type { AssistantAction } from "./assistant-types";
import { formatReminderTime } from "./reminders";

/** Runs a confirmed assistant action against the signed-in user's data. Throws on failure. */
export async function runAction(a: AssistantAction, assigneeEmail?: string): Promise<void> {
  const email = assigneeEmail?.trim() || null;
  switch (a.type) {
    case "save_memory": {
      if (!a.item || !a.location) throw new Error("Missing item or location");
      let id = a.memory_id;
      if (!id) {
        const { data } = await supabase.from("memories").select("id").ilike("item", a.item).maybeSingle();
        id = data?.id ?? null;
      }
      const res = id
        ? await supabase.from("memories").update({ item: a.item, location: a.location, updated_at: new Date().toISOString() }).eq("id", id)
        : await supabase.from("memories").insert({ item: a.item, location: a.location });
      if (res.error) throw res.error;
      return;
    }
    case "delete_memory": {
      if (!a.memory_id) throw new Error("Nothing to delete");
      const { error } = await supabase.from("memories").delete().eq("id", a.memory_id);
      if (error) throw error;
      return;
    }
    case "add_reminder": {
      if (!a.title) throw new Error("Missing reminder");
      const { error } = await supabase.from("reminders").insert({ title: a.title, due_at: a.due_at, kind: a.kind ?? "reminder" });
      if (error) throw error;
      return;
    }
    case "add_task": {
      if (!a.title || !a.assignee) throw new Error("Missing task or person");
      const { error } = await supabase.from("tasks").insert({ title: a.title, assignee: a.assignee, assignee_email: email, due_date: a.due_at ? a.due_at.slice(0, 10) : null });
      if (error) throw error;
      return;
    }
    case "handover_task": {
      if (!a.task_id || !a.assignee) throw new Error("Missing task or person");
      const { data: t } = await supabase.from("tasks").select("assignee").eq("id", a.task_id).single();
      const { error } = await supabase.from("tasks").update({ assignee: a.assignee, previous_assignee: t?.assignee ?? null, assignee_email: email, status: "pending", updated_at: new Date().toISOString() }).eq("id", a.task_id);
      if (error) throw error;
      return;
    }
    case "update_task_status": {
      if (!a.task_id || !a.status) throw new Error("Missing task");
      const { error } = await supabase.from("tasks").update({ status: a.status, updated_at: new Date().toISOString() }).eq("id", a.task_id);
      if (error) throw error;
      return;
    }
    case "none":
      return;
  }
}

export async function logInteraction(user_text: string, reply: string, intent: string | null) {
  await supabase.from("interactions").insert({ user_text, reply, intent });
}

export function describeAction(a: AssistantAction): string {
  switch (a.type) {
    case "save_memory": return `${a.item} → ${a.location}`;
    case "delete_memory": return `Forget: ${a.item ?? "this item"}`;
    case "add_reminder": return `${a.kind === "info" ? "Note" : "Reminder"}: ${a.title}${a.due_at ? ` · ${formatReminderTime(a.due_at)} IST` : ""}`;
    case "add_task": return `${a.title} · for ${a.assignee}${a.due_at ? ` · ${new Date(a.due_at).toLocaleDateString()}` : ""}`;
    case "handover_task": return `Hand over to ${a.assignee}`;
    case "update_task_status": return `Mark as ${a.status?.replace("_", " ")}`;
    default: return "";
  }
}

/** Most recent email used for this person, so "Brother" is remembered across tasks. */
export async function findKnownEmail(assignee: string): Promise<string> {
  const { data } = await supabase.from("tasks").select("assignee_email").ilike("assignee", assignee).not("assignee_email", "is", null).order("created_at", { ascending: false }).limit(1).maybeSingle();
  return data?.assignee_email ?? "";
}
