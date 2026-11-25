import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Bell, BellRing, Info, Trash2 } from "lucide-react";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";

export const Route = createFileRoute("/reminders")({
  head: () => ({
    meta: [
      { title: "Reminders – LifeRelay" },
      { name: "description", content: "Upcoming and completed reminders and important dates." },
      { property: "og:title", content: "Reminders – LifeRelay" },
      { property: "og:description", content: "Upcoming and completed reminders and important dates." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: RemindersPage,
});

function RemindersPage() {
  const qc = useQueryClient();
  const [perm, setPerm] = useState<string>("default");
  useEffect(() => { if ("Notification" in window) setPerm(Notification.permission); else setPerm("unsupported"); }, []);
  const { data = [] } = useQuery({
    queryKey: ["reminders"],
    queryFn: async () => (await supabase.from("reminders").select("*").order("due_at", { ascending: true, nullsFirst: false })).data ?? [],
  });
  const toggle = useMutation({
    mutationFn: async (r: { id: string; done: boolean }) => { await supabase.from("reminders").update({ done: r.done }).eq("id", r.id); },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["reminders"] }),
  });
  const del = useMutation({
    mutationFn: async (id: string) => { await supabase.from("reminders").delete().eq("id", id); },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["reminders"] }),
  });
  const upcoming = data.filter((r) => !r.done);
  const done = data.filter((r) => r.done);

  const Row = ({ r }: { r: (typeof data)[number] }) => (
    <div className="rounded-3xl bg-card p-4 shadow-sm grid grid-cols-[auto_auto_minmax(0,1fr)_auto] items-center gap-3">
      <Checkbox checked={r.done} onCheckedChange={(v) => toggle.mutate({ id: r.id, done: v === true })} aria-label={`Mark ${r.title} done`} className="size-6 rounded-full" />
      <div className={`grid size-10 place-items-center rounded-2xl ${r.kind === "info" ? "bg-accent text-accent-foreground" : "bg-secondary text-secondary-foreground"}`}>
        {r.kind === "info" ? <Info className="size-5" /> : <Bell className="size-5" />}
      </div>
      <div className="min-w-0">
        <div className={`font-bold ${r.done ? "line-through text-muted-foreground" : ""}`}>{r.title}</div>
        {r.due_at && <div className="text-sm text-muted-foreground">{format(new Date(r.due_at), "EEE, d MMM · h:mm a")}</div>}
      </div>
      <Button size="icon" variant="ghost" aria-label="Delete" onClick={() => del.mutate(r.id)}><Trash2 className="size-4" /></Button>
    </div>
  );

  return (
    <div className="max-w-3xl">
      <PageHeader title="Reminders" subtitle="Important dates and things to do." />
      <div className="px-5 md:px-10 space-y-3">
        {perm === "default" && (
          <div className="rounded-3xl bg-secondary p-4 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
            <p className="text-secondary-foreground">Get a notification when a reminder is due (while LifeRelay is open).</p>
            <Button className="rounded-full" onClick={async () => setPerm(await Notification.requestPermission())}><BellRing className="size-4" /> Turn on</Button>
          </div>
        )}
        <h2 className="font-bold text-lg pt-2">Upcoming</h2>
        {upcoming.length === 0 ? <p className="text-muted-foreground">No upcoming reminders. Try "Remind me to pay the electricity bill tomorrow."</p> : upcoming.map((r) => <Row key={r.id} r={r} />)}
        {done.length > 0 && <><h2 className="font-bold text-lg pt-4">Completed</h2>{done.map((r) => <Row key={r.id} r={r} />)}</>}
      </div>
    </div>
  );
}
