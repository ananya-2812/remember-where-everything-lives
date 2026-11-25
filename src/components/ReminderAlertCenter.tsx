import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BellRing, Check, Clock3, Volume2, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { Button } from "@/components/ui/button";
import { formatReminderTime, isDueReminder, reminderAlertKey } from "@/lib/reminders";
import { startAlarmSound, type AlarmPlayer } from "@/lib/alarm-sound";

type Reminder = Tables<"reminders">;

export function ReminderAlertCenter() {
  const qc = useQueryClient();
  const [active, setActive] = useState<Reminder | null>(null);
  const [soundBlocked, setSoundBlocked] = useState(false);
  const [busy, setBusy] = useState(false);
  const playerRef = useRef<AlarmPlayer | null>(null);
  const { data = [] } = useQuery({
    queryKey: ["reminders"],
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("reminders").select("*").order("due_at", { ascending: true, nullsFirst: false });
      if (error) throw error;
      return data;
    },
  });

  useEffect(() => {
    const check = () => {
      if (active) return;
      const now = Date.now();
      const due = data.find((r) => {
        if (!r.due_at || !isDueReminder(r)) return false;
        const dueTime = new Date(r.due_at).getTime();
        return dueTime > now - 60 * 60 * 1000 && !localStorage.getItem(reminderAlertKey(r.id, r.due_at));
      });
      if (due?.due_at) {
        localStorage.setItem(reminderAlertKey(due.id, due.due_at), "1");
        setActive(due);
      }
    };
    check();
    const timer = window.setInterval(check, 10_000);
    return () => window.clearInterval(timer);
  }, [data, active]);

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    setSoundBlocked(false);
    void startAlarmSound().then((player) => {
      if (cancelled) player.stop();
      else playerRef.current = player;
    }).catch(() => { if (!cancelled) setSoundBlocked(true); });
    return () => {
      cancelled = true;
      playerRef.current?.stop();
      playerRef.current = null;
    };
  }, [active]);

  async function playSound() {
    setSoundBlocked(false);
    try { playerRef.current = await startAlarmSound(); }
    catch { setSoundBlocked(true); }
  }

  async function act(action: "complete" | "dismiss" | 5 | 10) {
    if (!active || busy) return;
    setBusy(true);
    const now = new Date();
    const patch = action === "complete"
      ? { done: true, completed_at: now.toISOString(), dismissed_at: null }
      : action === "dismiss"
        ? { dismissed_at: now.toISOString(), notified_at: now.toISOString() }
        : { due_at: new Date(now.getTime() + action * 60_000).toISOString(), notified_at: null, dismissed_at: null, done: false, completed_at: null, notification_attempts: 0, last_notification_error: null };
    const { error } = await supabase.from("reminders").update(patch).eq("id", active.id);
    setBusy(false);
    if (!error) {
      setActive(null);
      await qc.invalidateQueries({ queryKey: ["reminders"] });
    }
  }

  if (!active) return null;
  return (
    <section role="alertdialog" aria-modal="false" aria-labelledby="due-reminder-title" className="fixed inset-x-4 bottom-24 z-50 mx-auto max-w-lg rounded-3xl border-2 border-primary bg-card p-5 shadow-[var(--shadow-soft)] md:bottom-6">
      <div className="flex items-start gap-3">
        <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-primary text-primary-foreground"><BellRing className="size-6" /></span>
        <div className="min-w-0">
          <p className="text-sm font-bold text-primary">Reminder due now</p>
          <h2 id="due-reminder-title" className="font-display text-2xl font-semibold">{active.title}</h2>
          {active.due_at && <p className="mt-1 text-sm text-muted-foreground">{formatReminderTime(active.due_at)} · India time</p>}
        </div>
      </div>
      {soundBlocked && <Button variant="outline" className="mt-4 w-full rounded-full" onClick={() => void playSound()}><Volume2 className="size-4" />Play alarm sound</Button>}
      <div className="mt-4 grid grid-cols-2 gap-2">
        <Button className="rounded-full" disabled={busy} onClick={() => void act("complete")}><Check className="size-4" />Completed</Button>
        <Button variant="outline" className="rounded-full" disabled={busy} onClick={() => void act("dismiss")}><X className="size-4" />Dismiss</Button>
        <Button variant="secondary" className="rounded-full" disabled={busy} onClick={() => void act(5)}><Clock3 className="size-4" />Snooze 5 min</Button>
        <Button variant="secondary" className="rounded-full" disabled={busy} onClick={() => void act(10)}><Clock3 className="size-4" />Snooze 10 min</Button>
      </div>
    </section>
  );
}
