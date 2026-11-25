import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Reset password – LifeRelay" },
      { name: "description", content: "Choose a new password for LifeRelay." },
      { property: "og:title", content: "Reset password – LifeRelay" },
      { property: "og:description", content: "Choose a new password for LifeRelay." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ResetPassword,
});

function ResetPassword() {
  const [pw, setPw] = useState("");
  const navigate = useNavigate();
  return (
    <div className="min-h-screen grid place-items-center px-5" style={{ background: "var(--gradient-hero)" }}>
      <form className="w-full max-w-sm rounded-3xl bg-card p-6 space-y-4 shadow-[var(--shadow-soft)]" onSubmit={async (e) => {
        e.preventDefault();
        const { error } = await supabase.auth.updateUser({ password: pw });
        if (error) { toast.error(error.message); return; }
        toast.success("Password updated");
        navigate({ to: "/" });
      }}>
        <h1 className="font-display text-2xl font-semibold">Set a new password</h1>
        <Input type="password" minLength={6} placeholder="New password" value={pw} onChange={(e) => setPw(e.target.value)} required />
        <Button type="submit" className="w-full rounded-full">Update password</Button>
      </form>
    </div>
  );
}
