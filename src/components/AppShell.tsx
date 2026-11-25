import { toast } from "sonner";
import { useEffect, type ReactNode } from "react";
import { Link, useLocation } from "@tanstack/react-router";
import { Bell, Brain, History, Home, Settings, Users } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { AuthScreen } from "./AuthScreen";

const NAV = [
  { to: "/", label: "Home", icon: Home },
  { to: "/memory", label: "Memory", icon: Brain },
  { to: "/reminders", label: "Reminders", icon: Bell },
  { to: "/tasks", label: "Tasks", icon: Users },
  { to: "/history", label: "History", icon: History },
  { to: "/settings", label: "Settings", icon: Settings },
] as const;

function ReminderNotifier() {
  const { data } = useQuery({
    queryKey: ["reminders"],
    refetchInterval: 60000,
    queryFn: async () => (await supabase.from("reminders").select("*").order("due_at", { ascending: true, nullsFirst: false })).data ?? [],
  });
  useEffect(() => {
    const check = () => {
      const now = Date.now();
      for (const r of data ?? []) {
        if (r.done || r.kind !== "reminder" || !r.due_at) continue;
        const due = new Date(r.due_at).getTime();
        const key = `notified-${r.id}`;
        if (due <= now && due > now - 60 * 60 * 1000 && !localStorage.getItem(key)) {
          localStorage.setItem(key, "1");
          // Always alert inside the app, so it works even where system notifications are blocked.
          toast(`Reminder: ${r.title}`, { duration: 60000 });
          try {
            if ("speechSynthesis" in window) window.speechSynthesis.speak(new SpeechSynthesisUtterance(`Reminder: ${r.title}`));
          } catch { /* ignore */ }
          if ("Notification" in window && Notification.permission === "granted") {
            try {
              new Notification("LifeRelay reminder", { body: r.title });
            } catch {
              // Mobile browsers require a service worker for notifications.
              navigator.serviceWorker?.getRegistration().then((reg) => reg?.showNotification("LifeRelay reminder", { body: r.title })).catch(() => {});
            }
          }
        }
      }
    };
    check();
    const t = setInterval(check, 10000);
    return () => clearInterval(t);
  }, [data]);
  return null;
}

export function AppShell({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const { pathname } = useLocation();
  if (pathname === "/reset-password") return <>{children}</>;
  if (loading) return <div className="min-h-screen bg-background" />;
  if (!user) return <AuthScreen />;

  return (
    <div className="min-h-screen bg-background md:flex">
      <ReminderNotifier />
      <aside className="hidden md:flex md:w-60 md:flex-col md:border-r md:bg-sidebar md:p-5 md:sticky md:top-0 md:h-screen">
        <Link to="/" className="font-display text-2xl font-semibold mb-8 px-2">LifeRelay</Link>
        <nav className="space-y-1">
          {NAV.map((n) => (
            <Link key={n.to} to={n.to} className="flex items-center gap-3 rounded-2xl px-3 py-2.5 text-[15px] font-semibold text-muted-foreground hover:bg-sidebar-accent" activeProps={{ className: "bg-sidebar-accent text-sidebar-accent-foreground" }} activeOptions={{ exact: n.to === "/" }}>
              <n.icon className="size-5" /> {n.label}
            </Link>
          ))}
        </nav>
      </aside>
      <main className="flex-1 pb-24 md:pb-8">{children}</main>
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t bg-card/95 backdrop-blur grid grid-cols-6">
        {NAV.map((n) => (
          <Link key={n.to} to={n.to} className="flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold text-muted-foreground" activeProps={{ className: "text-primary" }} activeOptions={{ exact: n.to === "/" }}>
            <n.icon className="size-5" />{n.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: ReactNode }) {
  return (
    <div className="px-5 pt-8 pb-4 md:px-10 md:pt-10 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3">
      <div className="min-w-0">
        <h1 className="font-display text-3xl md:text-4xl font-semibold">{title}</h1>
        {subtitle && <p className="text-muted-foreground mt-1">{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}
