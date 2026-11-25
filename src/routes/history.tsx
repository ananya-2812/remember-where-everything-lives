import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import { Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/AppShell";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/history")({
  head: () => ({
    meta: [
      { title: "History – LifeRelay" },
      { name: "description", content: "Your recent conversations with LifeRelay." },
      { property: "og:title", content: "History – LifeRelay" },
      { property: "og:description", content: "Your recent conversations with LifeRelay." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: HistoryPage,
});

function HistoryPage() {
  const qc = useQueryClient();
  const { data = [] } = useQuery({
    queryKey: ["interactions"],
    queryFn: async () => (await supabase.from("interactions").select("*").order("created_at", { ascending: false }).limit(100)).data ?? [],
  });
  const clear = useMutation({
    mutationFn: async () => { await supabase.from("interactions").delete().not("id", "is", null); },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["interactions"] }),
  });
  return (
    <div className="max-w-3xl">
      <PageHeader title="History" subtitle="Recent things you asked.">
        {data.length > 0 && <Button variant="outline" className="rounded-full" onClick={() => confirm("Clear all history?") && clear.mutate()}><Trash2 className="size-4" /> Clear</Button>}
      </PageHeader>
      <div className="px-5 md:px-10 space-y-3">
        {data.length === 0 ? <div className="rounded-3xl bg-card p-8 text-center text-muted-foreground">No conversations yet.</div> : data.map((i) => (
          <div key={i.id} className="rounded-3xl bg-card p-4 shadow-sm">
            <div className="text-xs text-muted-foreground">{formatDistanceToNow(new Date(i.created_at), { addSuffix: true })}</div>
            <p className="font-bold mt-1">"{i.user_text}"</p>
            <p className="text-muted-foreground mt-1">{i.reply}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
