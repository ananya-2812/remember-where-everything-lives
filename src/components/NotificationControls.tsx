import { useState } from "react";
import { BellRing, BellOff, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePushNotifications } from "@/hooks/use-push-notifications";
import { startAlarmSound } from "@/lib/alarm-sound";

export function NotificationControls() {
  const push = usePushNotifications();
  const [soundMessage, setSoundMessage] = useState<string | null>(null);

  async function testSound() {
    setSoundMessage(null);
    try {
      const player = await startAlarmSound();
      window.setTimeout(() => player.stop(), 2200);
      setSoundMessage("Alarm sound is working on this device.");
    } catch (cause) {
      setSoundMessage(cause instanceof Error ? cause.message : "Sound could not play in this browser.");
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex items-start gap-3 rounded-2xl bg-secondary p-4 text-secondary-foreground">
        {push.status === "enabled" ? <BellRing className="mt-0.5 size-5 shrink-0" /> : <BellOff className="mt-0.5 size-5 shrink-0" />}
        <div className="min-w-0 flex-1">
          <p className="font-bold">{push.status === "enabled" ? "Background alerts are on" : "Background alerts are not on"}</p>
          <p className="mt-1 text-sm">
            {push.status === "preview" && "Publish LifeRelay, then open it in its own tab to turn on device notifications."}
            {push.status === "denied" && "Notifications are blocked. Allow them in your browser's site settings, then return here."}
            {push.status === "unsupported" && "This browser cannot deliver Web Push alarms. Keep LifeRelay open for on-screen and spoken alerts."}
            {push.status === "prompt" && "Allow notifications so reminders can arrive when LifeRelay is closed."}
            {push.status === "disabled" && "Permission is allowed, but this device is not registered for background alerts."}
            {push.status === "enabled" && "This device can receive reminder notifications, using its normal notification sound."}
            {push.status === "loading" && "Checking this device's notification support…"}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {push.status !== "enabled" && !["preview", "unsupported", "denied", "loading"].includes(push.status) && (
          <Button className="rounded-full" disabled={push.busy} onClick={() => void push.enable()}><BellRing className="size-4" />{push.busy ? "Turning on…" : "Turn on notifications"}</Button>
        )}
        {push.status === "enabled" && <Button variant="outline" className="rounded-full" disabled={push.busy} onClick={() => void push.disable()}><BellOff className="size-4" />Turn off on this device</Button>}
        <Button variant="outline" className="rounded-full" onClick={() => void testSound()}><Volume2 className="size-4" />Test alarm sound</Button>
      </div>
      {(push.error || soundMessage) && <p className="text-sm text-muted-foreground">{push.error ?? soundMessage}</p>}
      <p className="text-xs text-muted-foreground">Closed-app alerts need browser and device support. Some phones silence notifications in battery-saver or Focus mode; LifeRelay never promises an alarm the device cannot deliver.</p>
    </div>
  );
}
