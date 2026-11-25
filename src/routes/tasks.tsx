import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowRightLeft, Plus, Trash2, User } from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const Route = createFileRoute("/tasks")({
  head: () => ({
    meta: [
      { title: "Responsibilities – LifeRelay" },
      { name: "description", content: "Tasks you've relayed to family and friends, and who is responsible." },
      { property: "og:title", content: "Responsibilities – LifeRelay" },
      { property: "og:description", content: "Track shared tasks: pending, in progress and completed." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: TasksPage,
});

const STATUS: Record<string, { label: string; cls: string }> = {
  pending: { label: "Pending", cls: "bg-warning/25 text-foreground" },
  in_progress: { label: "In progress", cls: "bg-secondary text-secondary-foreground" },
  completed: { label: "Completed", cls: "bg-success/20 text-foreground" },
};

function TasksPage() {
  const qc = useQueryClient();
  const [filter, setFilter] = useState("all");
  const [handover, setHandover] = useState<{ id: string; to: string; email: string } | null>(null);
  const [adding, setAdding] = useState<{ title: string; assignee: string; assignee_email: string; due_date: string } | null>(null);
  const { data = [] } = useQuery({
    queryKey: ["tasks"],
    queryFn: async () => (await supabase.from("tasks").select("*").order("created_at", { ascending: false })).data ?? [],
  });
  const update = useMutation({
    mutationFn: async (u: { id: string; patch: { status?: string; assignee?: string; previous_assignee?: string | null; assignee_email?: string | null } }) => {
      const { error } = await supabase.from("tasks").update({ ...u.patch, updated_at: new Date().toISOString() }).eq("id", u.id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["tasks"] }),
  });
  const add = useMutation({
    mutationFn: async (t: { title: string; assignee: string; assignee_email: string; due_date: string }) => { const { error } = await supabase.from("tasks").insert({ title: t.title, assignee: t.assignee, assignee_email: t.assignee_email.trim() || null, due_date: t.due_date || null }); if (error) throw error; },
    onSuccess: () => { setAdding(null); qc.invalidateQueries({ queryKey: ["tasks"] }); toast.success("Task assigned"); },
  });
  const del = useMutation({
    mutationFn: async (id: string) => { await supabase.from("tasks").delete().eq("id", id); },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["tasks"] }),
  });
  const people = Array.from(new Set(data.map((t) => t.assignee)));
  const list = data.filter((t) => filter === "all" || t.assignee === filter);

  return (
    <div className="max-w-3xl">
      <PageHeader title="Responsibilities" subtitle="Who's doing what.">
        <Button className="rounded-full" onClick={() => setAdding({ title: "", assignee: "", assignee_email: "", due_date: "" })}><Plus className="size-4" /> Add</Button>
      </PageHeader>
      <div className="px-5 md:px-10 space-y-3">
        <div className="flex gap-2 overflow-x-auto pb-1">
          {["all", ...people].map((p) => (
            <button key={p} onClick={() => setFilter(p)} className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-bold ${filter === p ? "bg-primary text-primary-foreground" : "bg-card"}`}>{p === "all" ? "Everyone" : p}</button>
          ))}
        </div>
        {adding && (
          <form className="rounded-3xl bg-card p-4 shadow-sm space-y-2" onSubmit={(e) => { e.preventDefault(); add.mutate(adding); }}>
            <Input placeholder="Task (e.g. Collect the parcel)" value={adding.title} onChange={(e) => setAdding({ ...adding, title: e.target.value })} required />
            <Input placeholder="Who? (e.g. Brother)" value={adding.assignee} onChange={(e) => setAdding({ ...adding, assignee: e.target.value })} required />
            <Input type="email" placeholder="Their email (optional)" value={adding.assignee_email} onChange={(e) => setAdding({ ...adding, assignee_email: e.target.value })} />
            <Input type="date" aria-label="Due date" value={adding.due_date} onChange={(e) => setAdding({ ...adding, due_date: e.target.value })} />
            <div className="flex gap-2"><Button type="submit" className="rounded-full">Assign</Button><Button type="button" variant="ghost" onClick={() => setAdding(null)}>Cancel</Button></div>
          </form>
        )}
        {list.length === 0 ? <div className="rounded-3xl bg-card p-8 text-center text-muted-foreground">No tasks yet. Try "Ask my brother to collect the parcel tomorrow."</div> : list.map((t) => (
          <div key={t.id} className="rounded-3xl bg-card p-4 shadow-sm space-y-3">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 items-start">
              <div className="min-w-0">
                <div className={`font-bold text-lg ${t.status === "completed" ? "line-through text-muted-foreground" : ""}`}>{t.title}</div>
                <div className="text-muted-foreground text-sm flex items-center gap-1.5 flex-wrap">
                  <User className="size-4" /> <span className="font-semibold text-foreground">{t.assignee}</span>
                  {t.assignee_email && <span>· {t.assignee_email}</span>}
                  {t.previous_assignee && <span>· handed over from {t.previous_assignee}</span>}
                  {t.due_date && <span>· due {format(new Date(t.due_date + "T00:00:00"), "d MMM")}</span>}
                </div>
              </div>
              <span className={`rounded-full px-3 py-1 text-xs font-bold ${STATUS[t.status]?.cls ?? ""}`}>{STATUS[t.status]?.label ?? t.status}</span>
            </div>
            {handover?.id === t.id ? (
              <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); update.mutate({ id: t.id, patch: { assignee: handover.to, previous_assignee: t.assignee, assignee_email: handover.email.trim() || null, status: "pending" } }); setHandover(null); toast.success(`Handed over to ${handover.to}`); }}>
                <Input autoFocus placeholder="Hand over to…" value={handover.to} onChange={(e) => setHandover({ ...handover, to: e.target.value })} required className="flex-1 min-w-36" />
                <Input type="email" placeholder="Their email (optional)" value={handover.email} onChange={(e) => setHandover({ ...handover, email: e.target.value })} className="flex-1 min-w-36" />
                <Button type="submit" className="rounded-full">Hand over</Button>
                <Button type="button" variant="ghost" onClick={() => setHandover(null)}>Cancel</Button>
              </form>
            ) : (
              <div className="flex gap-2 items-center flex-wrap">
                <Select value={t.status} onValueChange={(v) => update.mutate({ id: t.id, patch: { status: v } })}>
                  <SelectTrigger className="w-40 rounded-full" aria-label="Status"><SelectValue /></SelectTrigger>
                  <SelectContent>{Object.entries(STATUS).map(([k, v]) => <SelectItem key={k} value={k}>{v.label}</SelectItem>)}</SelectContent>
                </Select>
                <Button variant="outline" className="rounded-full" onClick={() => setHandover({ id: t.id, to: "", email: "" })}><ArrowRightLeft className="size-4" /> Hand over</Button>
                <Button size="icon" variant="ghost" aria-label="Delete task" onClick={() => del.mutate(t.id)}><Trash2 className="size-4" /></Button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
