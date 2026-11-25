import { z } from "zod";

export const INTENTS = [
  "save_memory",
  "retrieve_memory",
  "delete_memory",
  "add_reminder",
  "assign_task",
  "handover_task",
  "update_task_status",
  "clarify",
  "chat",
] as const;

export const ACTION_TYPES = [
  "none",
  "save_memory",
  "delete_memory",
  "add_reminder",
  "add_task",
  "handover_task",
  "update_task_status",
] as const;

export const assistantSchema = z.object({
  intent: z.enum(INTENTS),
  reply: z.string().describe("What to say right now. If an action needs confirmation, ask for it here."),
  confirm_reply: z
    .string()
    .nullable()
    .describe("What to say after the user confirms the action, e.g. 'Saved! Your college ID is in your blue bag.'"),
  action: z.object({
    type: z.enum(ACTION_TYPES),
    item: z.string().nullable(),
    location: z.string().nullable(),
    memory_id: z.string().nullable(),
    title: z.string().nullable(),
    due_at: z.string().nullable().describe("ISO 8601 datetime with offset, or null"),
    kind: z.enum(["reminder", "info"]).nullable(),
    assignee: z.string().nullable(),
    task_id: z.string().nullable(),
    status: z.enum(["pending", "in_progress", "completed"]).nullable(),
  }),
});

export type AssistantResult = z.infer<typeof assistantSchema>;
export type AssistantAction = AssistantResult["action"];

const SENSITIVE =
  /\b(password|passcode|pass code|pin|otp|one[- ]time code|cvv|cvc|security code|login code|2fa|verification code)\b/i;

/** True when text looks like it contains secret authentication details we must never store. */
export function looksSensitive(text: string): boolean {
  return SENSITIVE.test(text);
}

/** Simple spoken confirmation detection used while an action is waiting. */
export function parseConfirmation(text: string): "yes" | "no" | null {
  const t = text.trim().toLowerCase().replace(/[.!?,]/g, "");
  if (/^(yes|yeah|yep|sure|ok|okay|confirm|do it|go ahead|assign it|save it|please do|yes please)( please)?$/.test(t)) return "yes";
  if (/^(no|nope|cancel|don't|do not|stop|never mind|nevermind|no thanks)$/.test(t)) return "no";
  return null;
}
