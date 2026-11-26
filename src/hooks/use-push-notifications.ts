import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { applicationServerKey } from "@/lib/push-config";

export type PushStatus = "loading" | "unsupported" | "preview" | "prompt" | "denied" | "enabled" | "disabled";

function inLimitedPreview(): boolean {
  const host = window.location.hostname;
  return window.self !== window.top || host.startsWith("id-preview--") || host.includes("-dev.lovable.app");
}

export function usePushNotifications() {
  const [status, setStatus] = useState<PushStatus>("loading");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!("Notification" in window) || !("serviceWorker" in navigator) || !("PushManager" in window) || !window.isSecureContext) {
      setStatus("unsupported");
      return;
    }
    if (inLimitedPreview()) {
      setStatus("preview");
      return;
    }
    if (Notification.permission === "denied") {
      setStatus("denied");
      return;
    }
    const registration = await navigator.serviceWorker.getRegistration();
    const subscription = await registration?.pushManager.getSubscription();
    setStatus(subscription ? "enabled" : Notification.permission === "granted" ? "disabled" : "prompt");
  }, []);

  useEffect(() => { void refresh().catch(() => setStatus("unsupported")); }, [refresh]);

  const enable = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      if (inLimitedPreview()) throw new Error("Publish LifeRelay and open it in its own tab to enable background alerts.");
      if (!("Notification" in window) || !("serviceWorker" in navigator) || !("PushManager" in window)) throw new Error("This browser does not support background notifications.");
      const permission = Notification.permission === "default" ? await Notification.requestPermission() : Notification.permission;
      if (permission !== "granted") {
        setStatus(permission === "denied" ? "denied" : "prompt");
        throw new Error("Notification permission was not granted. You can allow it in your browser's site settings.");
      }
      const registration = await navigator.serviceWorker.register("/push-sw.js", { scope: "/" });
      await navigator.serviceWorker.ready;
      const existing = await registration.pushManager.getSubscription();
      const subscription = existing ?? await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: applicationServerKey(),
      });
      const p256dh = subscription.getKey("p256dh");
      const auth = subscription.getKey("auth");
      if (!p256dh || !auth) throw new Error("This browser did not provide the required notification keys.");
      const encode = (value: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(value))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
      const { error: saveError } = await supabase.from("push_subscriptions").upsert({
        endpoint: subscription.endpoint,
        p256dh: encode(p256dh),
        auth_key: encode(auth),
        expiration_time: subscription.expirationTime,
        user_agent: navigator.userAgent.slice(0, 300),
      }, { onConflict: "user_id,endpoint" });
      if (saveError) throw saveError;
      setStatus("enabled");
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Could not turn on notifications";
      setError(message.includes("Registration failed")
        ? "This browser could not register background push. Try a regular, non-private browser window; on-screen alarms still work while LifeRelay is open."
        : message);
    } finally {
      setBusy(false);
    }
  }, []);

  const disable = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const registration = await navigator.serviceWorker.getRegistration();
      const subscription = await registration?.pushManager.getSubscription();
      const endpoint = subscription?.endpoint;
      if (subscription) await subscription.unsubscribe();
      if (endpoint) {
        const { error: deleteError } = await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint);
        if (deleteError) throw deleteError;
      }
      setStatus("disabled");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not turn off notifications");
    } finally {
      setBusy(false);
    }
  }, []);

  return { status, busy, error, enable, disable, refresh };
}
