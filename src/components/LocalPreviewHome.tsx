import SmartSearchPanel from "./SmartSearchPanel";
import { useState } from "react";
import { Bell, Brain, Mic, MicOff, Send, Square, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSpeech } from "@/hooks/use-speech";
import { looksSensitive } from "@/lib/assistant-types";

const QUICK = [
  { icon: Brain, label: "Save a belonging", prompt: "I kept my college ID in my blue bag" },
  { icon: Brain, label: "Find something", prompt: "Where is my college ID?" },
  { icon: Bell, label: "Set a reminder", prompt: "Remind me tomorrow at 7 AM to take my college ID" },
  { icon: Users, label: "Assign a task", prompt: "Ask my brother to collect the parcel tomorrow" },
];

/** No Cloud hooks or server calls: the fresh-checkout Home stays isolated. */
export function LocalPreviewHome() {
  const speech = useSpeech("en-IN");
  const [text, setText] = useState("");
  const [reply, setReply] = useState("");

  function handle(input: string) {
    if (!input.trim()) return;
    setText("");
    const answer = looksSensitive(input)
      ? "I won't store passwords, PINs or verification codes."
      : "Key not set: the assistant and Cloud storage are unavailable in this local preview. Nothing was saved or assigned, and no alarm was scheduled.";
    setReply(answer);
    speech.speak(answer);
  }

  return (
    <main className="min-h-screen bg-background px-5 py-8 md:px-10">
      <div className="mx-auto max-w-3xl">
        <header className="mb-8 flex flex-wrap items-center justify-between gap-3">
          <span className="font-display text-2xl font-semibold">LifeRelay</span>
          <span className="text-sm font-semibold text-muted-foreground">Local preview · Not connected</span>
        </header>
        <p className="font-semibold text-muted-foreground">Hello 👋</p>
        <h1 className="mt-1 font-display text-3xl font-semibold md:text-4xl">What can I help you remember?</h1>
        <p role="status" className="mt-4 text-sm text-muted-foreground">Key not set. Sign-in, saved memories, reminders and shared tasks are unavailable in this local preview.</p>

        <div className="flex flex-col items-center py-8">
          <Button
            size="icon"
            aria-label={speech.listening ? "Stop listening" : "Tap to speak"}
            title={speech.listening ? "Stop listening" : "Tap to speak"}
            disabled={!speech.supported}
            onClick={() => speech.listening ? speech.stop() : speech.listen(handle)}
            className={`size-36 rounded-full shadow-[var(--shadow-soft)] ${speech.listening ? "mic-pulse" : ""}`}
          >
            {speech.listening ? <Square className="size-12" /> : speech.supported ? <Mic className="size-16" /> : <MicOff className="size-14" />}
          </Button>
          <p className="mt-4 min-h-6 text-center text-muted-foreground">
            {speech.listening ? speech.interim || "Listening…" : speech.supported ? "Tap and speak naturally" : "Voice isn't supported in this browser — type or use Wispr Flow below"}
          </p>
          {speech.error && <p className="mt-1 text-sm text-destructive">{speech.error}</p>}
        </div>

        <div className="grid grid-cols-2 gap-3">
          {QUICK.map((q) => (
            <Button key={q.label} variant="outline" onClick={() => handle(q.prompt)} className="h-auto min-h-20 flex-col items-start whitespace-normal bg-card p-4 text-left">
              <q.icon className="size-5 text-primary" />
              <span className="font-bold">{q.label}</span>
            </Button>
          ))}
        </div>
        {reply && <p role="alert" className="mt-6 rounded-lg border bg-card p-4">{reply}</p>}

        <form onSubmit={(e) => { e.preventDefault(); handle(text); }} className="mt-6 flex items-center gap-2 rounded-full bg-card p-2 pl-5 shadow-[var(--shadow-soft)]">
          <input aria-label="Type or dictate a message" value={text} onChange={(e) => setText(e.target.value)} placeholder="Type, or dictate with Wispr Flow…" className="min-w-0 flex-1 bg-transparent text-base outline-hidden" />
          <Button type="submit" size="icon" className="size-10 shrink-0 rounded-full" disabled={!text.trim()} aria-label="Send"><Send className="size-4" /></Button>
        </form>
        <p className="mt-3 text-center text-xs text-muted-foreground">Nothing is saved in this local preview. Background alarms are unavailable.</p>
        <SmartSearchPanel/>
      </div>
    </main>
  );
}
