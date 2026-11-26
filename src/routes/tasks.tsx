import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowRightLeft, Check, Plus, Trash2, User, X } from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Tables, TablesUpdate } from "@/integrations/supabase/types";
import { useAuth } from "@/hooks/use-auth";
import { PageHeader } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { canManageTask, canRespondToTask, TASK_STATUS } from "@/lib/tasks";

export const Route = createFileRoute("/tasks")({
  head: () => ({
    meta: [
      { title: "Responsibilities – LifeRelay" },
      { name: "description", content: "Share tasks with registered people, accept invitations and track responsibility." },
      { property: "og:title", content: "Responsibilities – LifeRelay" },
      { property: "og:description", content: "Track shared tasks: invitations, pending, in progress and completed." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: TasksPage,
});

type Task = Tables<"tasks">;
type TaskPatch = TablesUpdate<"tasks">;

function TasksPage() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const [filter, setFilter] = useState("all");
  const [handover, setHandover] = useState<{ id: string; to: string; email: string } | null>(null);
  const [adding, setAdding] = useState<{ title: string; assignee: string; assignee_email: string; due_date: string } | null>(null);
  const { data = [] } = useQuery({
    queryKey: ["tasks"],
    queryFn: async () => {
      const { data, error } = await supabase.from("tasks").select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  const update = useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: TaskPatch }) => {
      const { error } = await supabase.from("tasks").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["tasks"] }); qc.invalidateQueries({ queryKey: ["tasks", "open"] }); },
    onError: (error) => toast.error(error.message),
  });
  const add = useMutation({
    mutationFn: async (task: { title: string; assignee: string; assignee_email: string; due_date: string }) => {
      const { error } = await supabase.from("tasks").insert({
        title: task.title.trim(), assignee: task.assignee.trim(), assignee_email: task.assignee_email.trim() || null, due_date: task.due_date || null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setAdding(null);
      qc.invalidateQueries({ queryKey: ["tasks"] });
      qc.invalidateQueries({ queryKey: ["tasks", "open"] });
      toast.success("Task assigned. A matching registered user will see an invitation.");
    },
    onError: (error) => toast.error(error.message),
  });
  const del = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("tasks").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["tasks"] }); qc.invalidateQueries({ queryKey: ["tasks", "open"] }); },
  });

  function respond(task: Task, accepted: boolean) {
    update.mutate({ id: task.id, patch: {
      recipient_status: accepted ? "accepted" : "rejected",
      responded_at: new Date().toISOString(),
      status: accepted ? "in_progress" : "pending",
    } }, { onSuccess: () => toast.success(accepted ? "Task accepted" : "Task declined") });
  }

  const people = Array.from(new Set(data.map((task) => task.assignee)));
  const list = data.filter((task) => filter === "all" || task.assignee === filter);

  return (
    <div className="max-w-3xl">
      <PageHeader title="Responsibilities" subtitle="Share, accept and track who's doing what.">
        <Button className="rounded-full" onClick={() => setAdding({ title: "", assignee: "", assignee_email: "", due_date: "" })}><Plus className="size-4" />Add</Button>
      </PageHeader>
      <div className="space-y-3 px-5 md:px-10">
        <div className="flex gap-2 overflow-x-auto pb-1">
          {["all", ...people].map((person) => (
            <button key={person} onClick={() => setFilter(person)} className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-bold ${filter === person ? "bg-primary text-primary-foreground" : "bg-card"}`}>{person === "all" ? "Everyone" : person}</button>
          ))}
        </div>
        {adding && (
          <form className="space-y-2 rounded-3xl border-2 border-primary/30 bg-card p-4 shadow-sm" onSubmit={(event) => { event.preventDefault(); add.mutate(adding); }}>
            <Input placeholder="Task (e.g. Collect the parcel)" value={adding.title} onChange={(event) => setAdding({ ...adding, title: event.target.value })} required maxLength={200} />
            <Input placeholder="Who? (e.g. Brother)" value={adding.assignee} onChange={(event) => setAdding({ ...adding, assignee: event.target.value })} required maxLength={100} />
            <Input type="email" aria-label="Assignee's LifeRelay account email" placeholder="Their LifeRelay account email (optional)" value={adding.assignee_email} onChange={(event) => setAdding({ ...adding, assignee_email: event.target.value })} />
            <p className="text-xs text-muted-foreground">If this email belongs to a registered user, they can accept or reject the task.</p>
            <Input type="date" aria-label="Due date" value={adding.due_date} onChange={(event) => setAdding({ ...adding, due_date: event.target.value })} />
            <div className="flex gap-2"><Button type="submit" className="rounded-full" disabled={add.isPending}>Confirm assignment</Button><Button type="button" variant="ghost" onClick={() => setAdding(null)}>Cancel</Button></div>
          </form>
        )}
        {list.length === 0 ? <div className="rounded-3xl bg-card p-8 text-center text-muted-foreground">No tasks yet. Try “Ask my brother to collect the parcel tomorrow.”</div> : list.map((task) => {
          const incoming = Boolean(user && !canManageTask(task, user.id));
          const mayRespond = Boolean(user && canRespondToTask(task, user.id));
          return (
            <article key={task.id} className="space-y-3 rounded-3xl bg-card p-4 shadow-sm">
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className={`font-bold text-lg ${task.status === "completed" ? "line-through text-muted-foreground" : ""}`}>{task.title}</h2>
                    {incoming && <span className="rounded-full bg-accent px-2.5 py-1 text-xs font-bold text-accent-foreground">Shared with you</span>}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
                    <User className="size-4" /><span className="font-semibold text-foreground">{task.assignee}</span>
                    {task.previous_assignee && <span>· handed over from {task.previous_assignee}</span>}
                    {task.due_date && <span>· due {format(new Date(`${task.due_date}T00:00:00`), "d MMM")}</span>}
                  </div>
                  {task.recipient_status === "pending" && <p className="mt-1 text-sm font-semibold text-warning">Waiting for {incoming ? "your" : task.assignee + "’s"} response</p>}
                  {task.recipient_status === "accepted" && <p className="mt-1 text-sm font-semibold text-success">Accepted by {incoming ? "you" : task.assignee}</p>}
                  {task.recipient_status === "rejected" && <p className="mt-1 text-sm font-semibold text-destructive">Declined by {incoming ? "you" : task.assignee}</p>}
                </div>
                <span className={`rounded-full px-3 py-1 text-xs font-bold ${TASK_STATUS[task.status]?.cls ?? ""}`}>{TASK_STATUS[task.status]?.label ?? task.status}</span>
              </div>
              {mayRespond ? (
                <div className="flex flex-wrap gap-2">
                  <Button className="rounded-full" onClick={() => respond(task, true)}><Check className="size-4" />Accept task</Button>
                  <Button variant="outline" className="rounded-full" onClick={() => respond(task, false)}><X className="size-4" />Decline</Button>
                </div>
              ) : handover?.id === task.id && !incoming ? (
                <form className="space-y-2 rounded-2xl bg-secondary p-3" onSubmit={(event) => {
                  event.preventDefault();
                  update.mutate({ id: task.id, patch: { assignee: handover.to.trim(), previous_assignee: task.assignee, assignee_email: handover.email.trim() || null, status: "pending" } }, {
                    onSuccess: () => toast.success(`Handed over to ${handover.to}`),
                  });
                  setHandover(null);
                }}>
                  <p className="text-sm font-semibold text-secondary-foreground">Confirm who will take over. A registered recipient will get a new invitation.</p>
                  <div className="flex flex-wrap gap-2">
                    <Input autoFocus placeholder="Hand over to…" value={handover.to} onChange={(event) => setHandover({ ...handover, to: event.target.value })} required className="min-w-36 flex-1 bg-card" />
                    <Input type="email" placeholder="Their account email (optional)" value={handover.email} onChange={(event) => setHandover({ ...handover, email: event.target.value })} className="min-w-36 flex-1 bg-card" />
                  </div>
                  <div className="flex gap-2"><Button type="submit" className="rounded-full">Confirm handover</Button><Button type="button" variant="ghost" onClick={() => setHandover(null)}>Cancel</Button></div>
                </form>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  {(incoming ? task.recipient_status === "accepted" : true) && (
                    <Select value={task.status} onValueChange={(value) => update.mutate({ id: task.id, patch: { status: value } })}>
                      <SelectTrigger className="w-40 rounded-full" aria-label={`Status for ${task.title}`}><SelectValue /></SelectTrigger>
                      <SelectContent>{Object.entries(TASK_STATUS).map(([value, status]) => <SelectItem key={value} value={value}>{status.label}</SelectItem>)}</SelectContent>
                    </Select>
                  )}
                  {!incoming && <Button variant="outline" className="rounded-full" onClick={() => setHandover({ id: task.id, to: "", email: "" })}><ArrowRightLeft className="size-4" />Hand over</Button>}
                  {!incoming && <Button size="icon" variant="ghost" aria-label={`Delete ${task.title}`} onClick={() => confirm(`Delete “${task.title}”?`) && del.mutate(task.id)}><Trash2 className="size-4" /></Button>}
                </div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
