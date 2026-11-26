import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { BellRing, LogOut, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useProfile } from "@/hooks/use-profile";
import { PageHeader } from "@/components/AppShell";
import { NotificationControls } from "@/components/NotificationControls";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const Route = createFileRoute("/settings")({
  head: () => ({
    meta: [
      { title: "Settings – LifeRelay" },
      { name: "description", content: "Profile, language and privacy controls." },
      { property: "og:title", content: "Settings – LifeRelay" },
      { property: "og:description", content: "Profile, language and privacy controls." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: SettingsPage,
});

const LANGS = [
  ["en-IN", "English (India)"], ["hi-IN", "हिन्दी (Hindi)"], ["kn-IN", "ಕನ್ನಡ (Kannada)"],
  ["en-US", "English (US)"], ["en-GB", "English (UK)"],
  ["ta-IN", "Tamil"], ["te-IN", "Telugu"], ["es-ES", "Spanish"], ["fr-FR", "French"],
] as const;

function SettingsPage() {
  const { user } = useAuth();
  const { data: profile } = useProfile();
  const qc = useQueryClient();
  const [name, setName] = useState("");
  useEffect(() => { setName(profile?.display_name ?? ""); }, [profile?.display_name]);

  async function update(patch: { display_name?: string; language?: string; voice_replies?: boolean }) {
    if (!user) return;
    const { error } = await supabase.from("profiles").update(patch).eq("id", user.id);
    if (error) { toast.error("Couldn't save"); return; }
    qc.invalidateQueries({ queryKey: ["profile"] });
    toast.success("Saved");
  }

  async function signOut() {
    if ("serviceWorker" in navigator) {
      const registration = await navigator.serviceWorker.getRegistration();
      const subscription = await registration?.pushManager.getSubscription();
      if (subscription) {
        const endpoint = subscription.endpoint;
        await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint);
        await subscription.unsubscribe();
      }
    }
    await supabase.auth.signOut();
  }

  async function wipe() {
    if (!confirm("Delete ALL your saved belongings, reminders, tasks and history? This can't be undone.")) return;
    await Promise.all(["memories", "reminders", "tasks", "interactions"].map((t) =>
      supabase.from(t as "memories").delete().not("id", "is", null)));
    qc.invalidateQueries();
    toast.success("All your data was deleted");
  }

  return (
    <div className="max-w-2xl">
      <PageHeader title="Settings" />
      <div className="px-5 md:px-10 space-y-4">
        <section className="rounded-3xl bg-card p-5 shadow-sm space-y-4">
          <h2 className="font-bold text-lg">Profile</h2>
          <div className="space-y-1.5"><Label>Email</Label><p className="text-muted-foreground">{user?.email}</p></div>
          <form className="space-y-1.5" onSubmit={(e) => { e.preventDefault(); update({ display_name: name }); }}>
            <Label htmlFor="dn">Name</Label>
            <div className="flex gap-2"><Input id="dn" value={name} onChange={(e) => setName(e.target.value)} /><Button type="submit" className="rounded-full">Save</Button></div>
          </form>
        </section>
        <section className="rounded-3xl bg-card p-5 shadow-sm space-y-4">
          <h2 className="font-bold text-lg">Voice & language</h2>
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
            <Label>Speaking language</Label>
            <Select value={profile?.language ?? "en-IN"} onValueChange={(v) => update({ language: v })}>
              <SelectTrigger className="w-44 rounded-full"><SelectValue /></SelectTrigger>
              <SelectContent>{LANGS.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
            <div><Label>Spoken replies</Label><p className="text-sm text-muted-foreground">LifeRelay reads its answers aloud.</p></div>
            <Switch checked={profile?.voice_replies ?? true} onCheckedChange={(v) => update({ voice_replies: v })} />
          </div>
          <p className="text-sm text-muted-foreground">Choose your main language. You can mix English, Hindi and Kannada in one command; voice recognition availability depends on your browser.</p>
          <p className="text-sm text-muted-foreground">Using Wispr Flow? Dictate straight into the message box on Home and press Enter.</p>
        </section>
        <section className="rounded-3xl bg-card p-5 shadow-sm space-y-4">
          <h2 className="font-bold text-lg flex items-center gap-2"><BellRing className="size-5 text-primary" /> Notifications & alarm sound</h2>
          <NotificationControls />
        </section>
        <section className="rounded-3xl bg-card p-5 shadow-sm space-y-3">
          <h2 className="font-bold text-lg flex items-center gap-2"><ShieldCheck className="size-5 text-primary" /> Privacy</h2>
          <ul className="text-muted-foreground space-y-1 text-[15px] list-disc pl-5">
            <li>Your data is private to your account.</li>
            <li>Nothing is saved or assigned until you confirm.</li>
            <li>LifeRelay never stores passwords, PINs or login codes.</li>
            <li>If something isn't saved, LifeRelay says it doesn't know — it never guesses.</li>
          </ul>
          <Button variant="destructive" className="rounded-full" onClick={wipe}>Delete all my data</Button>
        </section>
        <Button variant="outline" className="rounded-full" onClick={() => void signOut()}><LogOut className="size-4" /> Sign out</Button>
      </div>
    </div>
  );
}
