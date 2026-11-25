import { createFileRoute, Link } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, Brain, Check, Loader2, Mic, MicOff, Send, Square, User, Users, X } from "lucide-react";
import { format } from "date-fns";
import { Button } from "@/components/ui/button";
import { TASK_STATUS, isOverdue, useOpenTasks } from "@/lib/tasks";
import { interpret } from "@/lib/assistant.functions";
import { parseConfirmation, type AssistantResult } from "@/lib/assistant-types";
import { describeAction, findKnownEmail, logInteraction, runAction } from "@/lib/actions";
import { Input } from "@/components/ui/input";
import { useSpeech } from "@/hooks/use-speech";
import { useProfile } from "@/hooks/use-profile";
import { supabase } from "@/integrations/supabase/client";
import { formatReminderTime, nextUpcomingReminder } from "@/lib/reminders";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "LifeRelay – Talk to your assistant" },
      { name: "description", content: "Tell LifeRelay where you kept things, ask where they are, set reminders and hand tasks to family." },
      { property: "og:title", content: "LifeRelay – Talk to your assistant" },
      { property: "og:description", content: "A voice-first assistant for belongings, reminders and shared responsibilities." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Home,
});

type Turn = { id: number; role: "user" | "assistant"; text: string };

const QUICK = [
  { icon: Brain, label: "Save a belonging", prompt: "I kept my college ID in my blue bag" },
  { icon: Brain, label: "Find something", prompt: "Where is my college ID?" },
  { icon: Bell, label: "Set a reminder", prompt: "Remind me tomorrow at 7 AM to take my college ID" },
  { icon: Users, label: "Assign a task", prompt: "Ask my brother to collect the parcel tomorrow" },
];

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

function Home() {
  const { data: profile } = useProfile();
  const lang = profile?.language ?? "en-IN";
  const voiceOn = profile?.voice_replies ?? true;
  const speech = useSpeech(lang);
  const { data: openTasks = [] } = useOpenTasks();
  const { data: reminders = [] } = useQuery({
    queryKey: ["reminders"],
    queryFn: async () => {
      const { data, error } = await supabase.from("reminders").select("*").order("due_at", { ascending: true, nullsFirst: false });
      if (error) throw error;
      return data;
    },
  });
  const nextReminder = nextUpcomingReminder(reminders);
  const ask = useServerFn(interpret);
  const qc = useQueryClient();
  const [text, setText] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [pending, setPending] = useState<{ result: AssistantResult; userText: string } | null>(null);
  const [thinking, setThinking] = useState(false);
  const [assigneeEmail, setAssigneeEmail] = useState("");
  const idRef = useRef(0);

  const say = (t: string) => {
    setTurns((prev) => [...prev, { id: ++idRef.current, role: "assistant", text: t }]);
    if (voiceOn) speech.speak(t);
  };

  async function confirm(yes: boolean) {
    if (!pending) return;
    const { result, userText } = pending;
    setPending(null);
    if (!yes) {
      say("Okay, I won't save that.");
      return;
    }
    try {
      await runAction(result.action, assigneeEmail);
      const reply = result.confirm_reply ?? "Done!";
      say(reply);
      await logInteraction(userText, reply, result.intent);
      qc.invalidateQueries();
    } catch {
      say("Sorry, I couldn't save that. Please try again.");
    }
  }

  async function handle(input: string) {
    const t = input.trim();
    if (!t || thinking) return;
    setText("");
    setTurns((prev) => [...prev, { id: ++idRef.current, role: "user", text: t }]);
    if (pending) {
      const c = parseConfirmation(t);
      if (c) return confirm(c === "yes");
      setPending(null);
    }
    setThinking(true);
    try {
      const res = await ask({ data: {
        text: t,
        now: new Intl.DateTimeFormat("en-IN", { dateStyle: "full", timeStyle: "long", timeZone: "Asia/Kolkata" }).format(new Date()),
        timeZone: "Asia/Kolkata",
        language: lang,
      } });
      if (!res.ok) return say(res.error);
      say(res.result.reply);
      if (res.result.action.type !== "none") {
        setPending({ result: res.result, userText: t });
        const who = res.result.action.assignee;
        setAssigneeEmail(who && ["add_task", "handover_task"].includes(res.result.action.type) ? await findKnownEmail(who) : "");
      }
      else {
        await logInteraction(t, res.result.reply, res.result.intent);
        qc.invalidateQueries({ queryKey: ["interactions"] });
      }
    } catch {
      say("Sorry, something went wrong. Please try again.");
    } finally {
      setThinking(false);
    }
  }

  const name = profile?.display_name?.split(" ")[0];

  return (
    <div className="min-h-[calc(100vh-5rem)] flex flex-col" style={{ background: "var(--gradient-hero)" }}>
      <div className="mx-auto w-full max-w-2xl flex-1 flex flex-col px-5 pt-8 md:pt-12">
        <p className="text-muted-foreground font-semibold">{greeting()}{name ? `, ${name}` : ""} 👋</p>
        <h1 className="font-display text-3xl md:text-4xl font-semibold mt-1">What can I help you remember?</h1>

        {nextReminder?.due_at && (
          <Link to="/reminders" className="mt-5 flex items-center gap-3 rounded-3xl bg-card p-4 shadow-sm transition-shadow hover:shadow-[var(--shadow-soft)]">
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-secondary text-secondary-foreground"><Bell className="size-5" /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-bold uppercase tracking-wide text-muted-foreground">Next reminder</span>
              <span className="block truncate font-bold">{nextReminder.title}</span>
              <span className="block text-sm text-muted-foreground">{formatReminderTime(nextReminder.due_at)} · IST</span>
            </span>
          </Link>
        )}

        <div className="flex flex-col items-center py-8">
          <button
            type="button"
            aria-label={speech.listening ? "Stop listening" : "Tap to speak"}
            onClick={() => (speech.listening ? speech.stop() : speech.listen(handle))}
            disabled={!speech.supported || thinking}
            className={`grid size-36 place-items-center rounded-full text-primary-foreground shadow-[var(--shadow-soft)] transition-transform active:scale-95 disabled:opacity-60 ${speech.listening ? "mic-pulse" : ""}`}
            style={{ background: "var(--gradient-mic)" }}
          >
            {thinking ? <Loader2 className="size-14 animate-spin" /> : speech.listening ? <Square className="size-12" /> : speech.supported ? <Mic className="size-16" /> : <MicOff className="size-14" />}
          </button>
          <p className="mt-4 text-center text-muted-foreground min-h-6">
            {speech.listening ? (speech.interim || "Listening…") : thinking ? "Thinking…" : speech.supported ? "Tap and speak naturally" : "Voice isn't supported in this browser — type or use Wispr Flow below"}
          </p>
          {speech.error && <p className="text-destructive text-sm mt-1">{speech.error}</p>}
        </div>

        <div className="space-y-3 flex-1 pb-28">
          {turns.length === 0 && (
            <div className="grid grid-cols-2 gap-3">
              {QUICK.map((q) => (
                <button key={q.label} onClick={() => handle(q.prompt)} className="rounded-2xl bg-card p-4 text-left shadow-sm hover:shadow-[var(--shadow-soft)] transition-shadow">
                  <q.icon className="size-5 text-primary mb-2" />
                  <div className="font-bold">{q.label}</div>
                  <div className="text-sm text-muted-foreground mt-0.5">"{q.prompt}"</div>
                </button>
              ))}
            </div>
          )}
          {turns.map((t) => (
            <div key={t.id} className={`flex ${t.role === "user" ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[85%] rounded-3xl px-4 py-3 text-[16px] ${t.role === "user" ? "bg-primary text-primary-foreground rounded-br-md" : "bg-card shadow-sm rounded-bl-md"}`}>
                {t.text}
              </div>
            </div>
          ))}
          {pending && (
            <div className="rounded-3xl border-2 border-primary/30 bg-card p-4">
              <p className="text-sm font-semibold text-muted-foreground">Please confirm</p>
              <p className="font-bold text-lg mt-1">{describeAction(pending.result.action)}</p>
              {["add_task", "handover_task"].includes(pending.result.action.type) && (
                <div className="mt-3 space-y-1">
                  <label htmlFor="assignee-email" className="text-sm font-semibold">{pending.result.action.assignee}'s email (optional)</label>
                  <Input id="assignee-email" type="email" placeholder="name@example.com" value={assigneeEmail} onChange={(e) => setAssigneeEmail(e.target.value)} />
                  <p className="text-xs text-muted-foreground">If this is their LifeRelay account email, they'll get a task invitation to accept or reject.</p>
                </div>
              )}
              <div className="mt-3 flex gap-2">
                <Button className="rounded-full" onClick={() => confirm(true)}><Check className="size-4" /> Yes, confirm</Button>
                <Button variant="outline" className="rounded-full" onClick={() => confirm(false)}><X className="size-4" /> Cancel</Button>
              </div>
              <p className="text-xs text-muted-foreground mt-2">You can also just say "yes" or "cancel".</p>
            </div>
          )}
          {openTasks.length > 0 && (
            <section className="rounded-3xl bg-card p-4 shadow-sm" aria-labelledby="open-resp-title">
              <div className="flex items-baseline justify-between gap-3">
                <h2 id="open-resp-title" className="font-bold">Open responsibilities</h2>
                <Link to="/tasks" className="shrink-0 text-sm font-bold text-primary underline-offset-4 hover:underline">See all</Link>
              </div>
              <ul className="mt-1 divide-y divide-border">
                {openTasks.slice(0, 4).map((t) => {
                  const st = TASK_STATUS[t.status];
                  const late = isOverdue(t.due_date);
                  return (
                    <li key={t.id} className="flex items-center gap-3 py-2.5">
                      <span aria-hidden className={`size-2.5 shrink-0 rounded-full ${st?.dot ?? "bg-muted-foreground/40"}`} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-semibold leading-tight">{t.title}</div>
                        <div className="mt-0.5 truncate text-sm text-muted-foreground">
                          <User className="mr-1 inline size-3.5 shrink-0" />
                          <span className="font-semibold text-foreground">{t.assignee}</span>
                          {t.due_date && (
                            <span className={late ? "font-bold text-warning" : ""}>
                              {" "}· {late ? "overdue" : "due"} {format(new Date(`${t.due_date}T00:00:00`), "d MMM")}
                            </span>
                          )}
                        </div>
                      </div>
                      <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${st?.cls ?? ""}`}>{st?.label ?? t.status}</span>
                    </li>
                  );
                })}
              </ul>
              {openTasks.length > 4 && (
                <p className="mt-1 text-xs text-muted-foreground">
                  +{openTasks.length - 4} more — <Link to="/tasks" className="underline">see all</Link>
                </p>
              )}
            </section>
          )}
        </div>

        <form onSubmit={(e) => { e.preventDefault(); handle(text); }} className="sticky bottom-20 md:bottom-6 mt-6 mb-6 flex items-center gap-2 rounded-full bg-card p-2 pl-5 shadow-[var(--shadow-soft)]">
          <input
            aria-label="Type or dictate a message"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Type, or dictate with Wispr Flow…"
            className="flex-1 min-w-0 bg-transparent text-[16px] outline-hidden"
          />
          <Button type="submit" size="icon" className="rounded-full size-10 shrink-0" disabled={!text.trim() || thinking} aria-label="Send"><Send className="size-4" /></Button>
        </form>
        <p className="text-center text-xs text-muted-foreground -mt-4 mb-4">Nothing is saved until you confirm. <Link to="/settings" className="underline">Privacy</Link></p>
      </div>
    </div>
  );
}
