import { createServerFn } from "@tanstack/react-start";
import { streamText, Output } from "ai";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assistantSchema, looksSensitive, type AssistantResult } from "./assistant-types";
import { createGatewayProvider } from "./ai-gateway.server";

const inputSchema = z.object({
  text: z.string().min(1).max(1000),
  now: z.string(),
  timeZone: z.string().max(80),
  language: z.string().max(20).default("en-IN"),
});

const emptyAction: AssistantResult["action"] = {
  type: "none", item: null, location: null, memory_id: null, title: null,
  due_at: null, kind: null, assignee: null, task_id: null, status: null,
};

export type InterpretResponse = { ok: true; result: AssistantResult } | { ok: false; error: string };

export const interpret = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => inputSchema.parse(d))
  .handler(async ({ data, context }): Promise<InterpretResponse> => {
    const { supabase } = context;
    const [mem, tasks, rem] = await Promise.all([
      supabase.from("memories").select("id,item,location,updated_at").order("updated_at", { ascending: false }).limit(200),
      supabase.from("tasks").select("id,title,assignee,status,due_date").neq("status", "completed").limit(100),
      supabase.from("reminders").select("id,title,due_at,kind,done").eq("done", false).limit(100),
    ]);

    const apiKey = process.env["LOVABLE_API_KEY"];
    if (!apiKey) return { ok: false, error: "The assistant isn't configured yet." };

    const instructions = `You are LifeRelay, a warm, concise voice assistant that remembers where things are, keeps reminders and relays tasks to family/friends.
Current time: ${data.now} (reminder time zone ${data.timeZone}). Resolve relative dates ("tomorrow", "December 5", "nalne", "kal") to ISO 8601 with the Asia/Kolkata offset; default time 09:00 when none is given. Keep the exact hour and minutes when spoken.
The user's main speech language is ${data.language}. Understand English, Hindi, Kannada and code-switched mixtures of these languages. Write reply and confirm_reply in the user's language or natural mixed style. Keep action values such as status and kind in English.

The user's SAVED BELONGINGS (the only truth about locations):
${JSON.stringify(mem.data ?? [])}
OPEN TASKS:
${JSON.stringify(tasks.data ?? [])}
UPCOMING REMINDERS / INFO:
${JSON.stringify(rem.data ?? [])}

Rules:
- Decide the intent. Replies are short, friendly, spoken-style, one or two sentences, no markdown.
- save_memory: action save_memory with a clean item ("college ID") and location ("your blue bag" -> "blue bag"). If the item already exists, set memory_id (it will be moved). reply asks to confirm, e.g. "Save that your college ID is in your blue bag?" confirm_reply: "Saved! Your college ID is in your blue bag."
- retrieve_memory: answer ONLY from SAVED BELONGINGS, using the most recent entry. Match loosely (keys ~ house keys). If not saved, say clearly you don't know where it is and offer to remember it. NEVER guess or invent a location. action none.
- delete_memory: set memory_id of the match; ask to confirm. If no match, say it isn't saved.
- add_reminder: kind "reminder" for things to do, "info" for facts/dates like "My exam is on December 5". Set title and due_at. Ask to confirm.
- assign_task: action add_task with title (imperative, e.g. "Collect the parcel"), assignee as a person/relation ("Brother", "Sister", a name), due_at if mentioned. reply like "I've prepared a task for your brother: collect the parcel tomorrow. Would you like to assign it?" confirm_reply "Done! Your brother is now responsible for collecting the parcel."
- handover_task: user is unavailable and wants an existing task moved, or creates one for someone else because they're busy. If an OPEN TASK matches, action handover_task with task_id and new assignee; otherwise action add_task. Ask to confirm.
- update_task_status: match an OPEN TASK, set task_id and status. Ask to confirm.
- clarify: if anything required is missing (no location, no person, unclear item), ask a specific question and set action none.
- chat: greetings or questions about upcoming reminders/tasks - answer from the lists above.
- Never store passwords, PINs, OTPs, card or login details; refuse politely with action none.
- confirm_reply is null when action is none.`;

    try {
      const provider = createGatewayProvider(apiKey);
      const result = streamText({
        model: provider.responses("openai/gpt-6.1-sol"),
        instructions,
        messages: [{ role: "user", content: data.text }],
        output: Output.object({ schema: assistantSchema }),
        providerOptions: {
          openai: {
            forceReasoning: true,
            reasoningEffort: "low",
            reasoningSummary: "auto",
            store: false,
            include: ["reasoning.encrypted_content"],
          },
        },
      });
      const output = (await result.output) as AssistantResult;
      // Deterministic privacy guard: never let secrets become stored memories or reminders.
      if (looksSensitive(data.text) && output.action.type !== "none") {
        return {
          ok: true,
          result: {
            intent: "chat",
            reply: "For your safety I don't store passwords, PINs or login codes. Please keep those in a password manager.",
            confirm_reply: null,
            action: emptyAction,
          },
        };
      }
      return { ok: true, result: output };
    } catch (err) {
      console.error("assistant error", err);
      const status = (err as { statusCode?: number }).statusCode;
      if (status === 429) return { ok: false, error: "I'm getting a lot of requests right now. Please try again in a moment." };
      if (status === 402) return { ok: false, error: "AI credits have run out for this workspace. Add credits to keep using the assistant." };
      return { ok: false, error: "Sorry, I couldn't understand that just now. Please try again." };
    }
  });
