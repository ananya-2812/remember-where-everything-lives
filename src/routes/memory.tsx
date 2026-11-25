import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MapPin, Pencil, Plus, Trash2 } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/memory")({
  head: () => ({
    meta: [
      { title: "Personal Memory – LifeRelay" },
      { name: "description", content: "Everything you've told LifeRelay about where your belongings are." },
      { property: "og:title", content: "Personal Memory – LifeRelay" },
      { property: "og:description", content: "Your saved belongings and their locations." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: MemoryPage,
});

function MemoryPage() {
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<{ id: string | null; item: string; location: string } | null>(null);
  const { data = [], isLoading } = useQuery({
    queryKey: ["memories"],
    queryFn: async () => (await supabase.from("memories").select("*").order("updated_at", { ascending: false })).data ?? [],
  });
  const save = useMutation({
    mutationFn: async (m: { id: string | null; item: string; location: string }) => {
      const res = m.id
        ? await supabase.from("memories").update({ item: m.item, location: m.location, updated_at: new Date().toISOString() }).eq("id", m.id)
        : await supabase.from("memories").insert({ item: m.item, location: m.location });
      if (res.error) throw res.error;
    },
    onSuccess: () => { setEditing(null); qc.invalidateQueries({ queryKey: ["memories"] }); toast.success("Saved"); },
    onError: (e) => toast.error(e.message.includes("duplicate") ? "That item is already saved — edit it instead." : "Couldn't save"),
  });
  const del = useMutation({
    mutationFn: async (id: string) => { const { error } = await supabase.from("memories").delete().eq("id", id); if (error) throw error; },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["memories"] }); toast.success("Forgotten"); },
  });
  const list = data.filter((m) => `${m.item} ${m.location}`.toLowerCase().includes(q.toLowerCase()));

  return (
    <div className="max-w-3xl">
      <PageHeader title="Personal Memory" subtitle="Where you kept your things.">
        <Button className="rounded-full" onClick={() => setEditing({ id: null, item: "", location: "" })}><Plus className="size-4" /> Add</Button>
      </PageHeader>
      <div className="px-5 md:px-10 space-y-3">
        <Input placeholder="Search belongings…" value={q} onChange={(e) => setQ(e.target.value)} className="h-11 rounded-full bg-card" />
        {editing && (
          <form className="rounded-3xl bg-card p-4 shadow-sm space-y-2" onSubmit={(e) => { e.preventDefault(); save.mutate(editing); }}>
            <Input placeholder="Item (e.g. house keys)" value={editing.item} onChange={(e) => setEditing({ ...editing, item: e.target.value })} required />
            <Input placeholder="Location (e.g. top drawer)" value={editing.location} onChange={(e) => setEditing({ ...editing, location: e.target.value })} required />
            <div className="flex gap-2"><Button type="submit" className="rounded-full" disabled={save.isPending}>Save</Button><Button type="button" variant="ghost" onClick={() => setEditing(null)}>Cancel</Button></div>
          </form>
        )}
        {isLoading ? <p className="text-muted-foreground">Loading…</p> : list.length === 0 ? (
          <div className="rounded-3xl bg-card p-8 text-center text-muted-foreground">Nothing saved yet. Try saying "I kept my keys in the top drawer."</div>
        ) : list.map((m) => (
          <div key={m.id} className="rounded-3xl bg-card p-4 shadow-sm grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3">
            <div className="grid size-11 place-items-center rounded-2xl bg-secondary text-secondary-foreground"><MapPin className="size-5" /></div>
            <div className="min-w-0">
              <div className="font-bold text-lg truncate capitalize">{m.item}</div>
              <div className="text-muted-foreground">in {m.location} · updated {formatDistanceToNow(new Date(m.updated_at), { addSuffix: true })}</div>
            </div>
            <div className="flex">
              <Button size="icon" variant="ghost" aria-label={`Edit ${m.item}`} onClick={() => setEditing({ id: m.id, item: m.item, location: m.location })}><Pencil className="size-4" /></Button>
              <Button size="icon" variant="ghost" aria-label={`Delete ${m.item}`} onClick={() => confirm(`Forget where ${m.item} is?`) && del.mutate(m.id)}><Trash2 className="size-4" /></Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
