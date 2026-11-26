import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Bell, Clock3, Info, Pencil, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Tables, TablesUpdate } from "@/integrations/supabase/types";
import { PageHeader } from "@/components/AppShell";
import { NotificationControls } from "@/components/NotificationControls";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { formatReminderTime, kolkataInputToIso, reminderBucket, toKolkataInput } from "@/lib/reminders";

export const Route = createFileRoute("/reminders")({
  validateSearch: (search: Record<string, unknown>): { reminder?: string; action?: string } => ({
    ...(typeof search["reminder"] === "string" ? { reminder: search["reminder"] } : {}),
    ...(typeof search["action"] === "string" ? { action: search["action"] } : {}),
  }),
  head: () => ({
    meta: [
      { title: "Smart Reminders & Alarms – LifeRelay" },
      { name: "description", content: "Voice reminders with device alerts, sound, snooze, missed reminders and editing." },
      { property: "og:title", content: "Smart Reminders & Alarms – LifeRelay" },
      { property: "og:description", content: "Persistent reminders and alarms with notification controls." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: RemindersPage,
});

type Reminder = Tables<"reminders">;
type Editor = { id: string | null; title: string; dueLocal: string; kind: string };

function RemindersPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const search = Route.useSearch();
  const handledAction = useRef<string | null>(null);
  const [editing, setEditing] = useState<Editor | null>(null);
  const [now, setNow] = useState<Date | null>(null);
  const { data = [] } = useQuery({
    queryKey: ["reminders"],
    queryFn: async () => {
      const { data, error } = await supabase.from("reminders").select("*").order("due_at", { ascending: true, nullsFirst: false });
      if (error) throw error;
      return data;
    },
  });

  useEffect(() => {
    setNow(new Date());
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const update = useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: TablesUpdate<"reminders"> }) => {
      const { error } = await supabase.from("reminders").update(patch).eq("id", id);
      if (error) throw error;
    },
    onSuccess: async () => { await qc.refetchQueries({ queryKey: ["reminders"] }); },
    onError: (error) => toast.error(error.message),
  });

  useEffect(() => {
    if (!search.reminder || !search.action || !["complete", "dismiss", "snooze5", "snooze10"].includes(search.action) || !data.length) return;
    const actionKey = `${search.reminder}:${search.action}`;
    if (handledAction.current === actionKey) return;
    const reminder = data.find((r) => r.id === search.reminder);
    if (!reminder) return;
    handledAction.current = actionKey;
    const action = search.action;
    const timestamp = new Date();
    const patch: TablesUpdate<"reminders"> = action === "complete"
      ? { done: true, completed_at: timestamp.toISOString(), dismissed_at: null }
      : action === "dismiss"
        ? { dismissed_at: timestamp.toISOString(), notified_at: timestamp.toISOString() }
        : action === "snooze5" || action === "snooze10"
          ? { due_at: new Date(timestamp.getTime() + (action === "snooze5" ? 5 : 10) * 60_000).toISOString(), notified_at: null, dismissed_at: null, done: false, completed_at: null, notification_attempts: 0 }
          : {};
    void update.mutateAsync({ id: reminder.id, patch }).then(() => {
      toast.success(action === "complete" ? "Marked completed" : action === "dismiss" ? "Reminder dismissed" : "Reminder snoozed");
      void navigate({ to: "/reminders", search: {}, replace: true });
    }).catch(() => { handledAction.current = null; });
  }, [search.reminder, search.action, data, navigate, update.mutateAsync]);

  const save = useMutation({
    mutationFn: async (editor: Editor) => {
      if (editor.kind === "reminder" && !editor.dueLocal) throw new Error("Choose the alarm date and time");
      const due_at = editor.dueLocal ? kolkataInputToIso(editor.dueLocal) : null;
      const patch = { title: editor.title.trim(), due_at, kind: editor.kind, notified_at: null, dismissed_at: null, notification_attempts: 0, last_notification_error: null };
      const response = editor.id
        ? await supabase.from("reminders").update(patch).eq("id", editor.id)
        : await supabase.from("reminders").insert(patch);
      if (response.error) throw response.error;
    },
    onSuccess: async () => {
      setEditing(null);
      await qc.refetchQueries({ queryKey: ["reminders"] });
      toast.success("Reminder saved for India Standard Time");
    },
    onError: (error) => toast.error(error.message),
  });
  const del = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("reminders").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: async () => { await qc.refetchQueries({ queryKey: ["reminders"] }); toast.success("Reminder deleted"); },
  });

  const current = now ?? new Date();
  const upcoming = data.filter((r) => reminderBucket(r, current) === "upcoming");
  const missed = data.filter((r) => reminderBucket(r, current) === "missed");
  const completed = data.filter((r) => reminderBucket(r, current) === "completed");

  function snooze(reminder: Reminder, minutes: number) {
    update.mutate({ id: reminder.id, patch: {
      due_at: new Date(Date.now() + minutes * 60_000).toISOString(), notified_at: null, dismissed_at: null,
      done: false, completed_at: null, notification_attempts: 0, last_notification_error: null,
    } });
  }

  const Row = ({ reminder }: { reminder: Reminder }) => (
    <article className="rounded-3xl bg-card p-4 shadow-sm">
      <div className="grid grid-cols-[auto_auto_minmax(0,1fr)_auto] items-center gap-3">
        <Checkbox
          checked={reminder.done}
          onCheckedChange={(checked) => update.mutate({ id: reminder.id, patch: checked === true
            ? { done: true, completed_at: new Date().toISOString(), dismissed_at: null }
            : { done: false, completed_at: null, notified_at: null } })}
          aria-label={`Mark ${reminder.title} ${reminder.done ? "not completed" : "completed"}`}
          className="size-6 rounded-full"
        />
        <span className={`grid size-10 place-items-center rounded-2xl ${reminder.kind === "info" ? "bg-accent text-accent-foreground" : "bg-secondary text-secondary-foreground"}`}>
          {reminder.kind === "info" ? <Info className="size-5" /> : <Bell className="size-5" />}
        </span>
        <div className="min-w-0">
          <h3 className={`font-bold ${reminder.done ? "line-through text-muted-foreground" : ""}`}>{reminder.title}</h3>
          {reminder.due_at && <p className="text-sm text-muted-foreground">{formatReminderTime(reminder.due_at)} · IST</p>}
          {reminder.dismissed_at && <p className="text-xs font-bold text-muted-foreground">Dismissed</p>}
        </div>
        <div className="flex">
          <Button size="icon" variant="ghost" aria-label={`Edit ${reminder.title}`} onClick={() => setEditing({ id: reminder.id, title: reminder.title, dueLocal: toKolkataInput(reminder.due_at), kind: reminder.kind })}><Pencil className="size-4" /></Button>
          <Button size="icon" variant="ghost" aria-label={`Delete ${reminder.title}`} onClick={() => confirm(`Delete “${reminder.title}”?`) && del.mutate(reminder.id)}><Trash2 className="size-4" /></Button>
        </div>
      </div>
      {!reminder.done && !reminder.dismissed_at && (
        <div className="mt-3 flex flex-wrap gap-2 pl-9">
          <Button size="sm" variant="secondary" className="rounded-full" onClick={() => snooze(reminder, 5)}><Clock3 className="size-4" />Snooze 5</Button>
          <Button size="sm" variant="secondary" className="rounded-full" onClick={() => snooze(reminder, 10)}><Clock3 className="size-4" />Snooze 10</Button>
          <Button size="sm" variant="ghost" className="rounded-full" onClick={() => update.mutate({ id: reminder.id, patch: { dismissed_at: new Date().toISOString(), notified_at: new Date().toISOString() } })}><X className="size-4" />Dismiss</Button>
        </div>
      )}
    </article>
  );

  return (
    <div className="max-w-3xl">
      <PageHeader title="Reminders & alarms" subtitle="India Standard Time · voice or manual">
        <Button className="rounded-full" onClick={() => setEditing({ id: null, title: "", dueLocal: "", kind: "reminder" })}><Plus className="size-4" />Add</Button>
      </PageHeader>
      <div className="space-y-5 px-5 md:px-10">
        <section className="rounded-3xl bg-card p-4 shadow-sm"><NotificationControls /></section>
        {editing && (
          <form className="space-y-3 rounded-3xl border-2 border-primary/30 bg-card p-4 shadow-sm" onSubmit={(event) => { event.preventDefault(); save.mutate(editing); }}>
            <h2 className="font-bold text-lg">{editing.id ? "Edit reminder" : "New reminder or alarm"}</h2>
            <Input aria-label="Reminder title" placeholder="What should I remind you about?" value={editing.title} onChange={(event) => setEditing({ ...editing, title: event.target.value })} required maxLength={200} />
            <label className="block text-sm font-bold" htmlFor="reminder-due">Date and exact time (India Standard Time)</label>
            <Input id="reminder-due" type="datetime-local" value={editing.dueLocal} onChange={(event) => setEditing({ ...editing, dueLocal: event.target.value })} required={editing.kind === "reminder"} />
            <div className="flex gap-2">
              <Button type="submit" className="rounded-full" disabled={save.isPending}>{save.isPending ? "Saving…" : "Save reminder"}</Button>
              <Button type="button" variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
            </div>
          </form>
        )}
        <ReminderSection title="Upcoming" reminders={upcoming} empty="No upcoming reminders. Try “Remind me tomorrow at 7 AM to take my college ID.”" Row={Row} />
        <ReminderSection title="Missed" reminders={missed} empty="No missed reminders." Row={Row} />
        <ReminderSection title="Completed" reminders={completed} empty="Completed reminders will appear here." Row={Row} />
      </div>
    </div>
  );
}

function ReminderSection({ title, reminders, empty, Row }: { title: string; reminders: Reminder[]; empty: string; Row: ({ reminder }: { reminder: Reminder }) => React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-3 flex items-center gap-2 font-bold text-lg">{title}<span className="rounded-full bg-secondary px-2 py-0.5 text-xs text-secondary-foreground">{reminders.length}</span></h2>
      <div className="space-y-3">{reminders.length ? reminders.map((reminder) => <Row key={reminder.id} reminder={reminder} />) : <p className="text-sm text-muted-foreground">{empty}</p>}</div>
    </section>
  );
}
