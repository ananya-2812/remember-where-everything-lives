import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";
import { VAPID_PUBLIC_KEY } from "@/lib/push-config";

export const Route = createFileRoute("/api/public/jobs/send-reminders")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;
        const privateKey = process.env["VAPID_PRIVATE_KEY"];
        const subject = process.env["VAPID_SUBJECT"];
        if (!privateKey || !subject) return Response.json({ error: "Push delivery is not configured" }, { status: 500 });

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { buildPushPayload } = await import("@block65/webcrypto-web-push");
        const now = new Date();
        const earliest = new Date(now.getTime() - 15 * 60_000).toISOString();
        const { data: reminders, error } = await supabaseAdmin.from("reminders")
          .select("id,user_id,title,due_at")
          .eq("done", false).is("dismissed_at", null).is("notified_at", null)
          .not("due_at", "is", null).lte("due_at", now.toISOString()).gte("due_at", earliest)
          .order("due_at", { ascending: true }).limit(50);
        if (error) return Response.json({ error: error.message }, { status: 500 });

        let delivered = 0;
        let failed = 0;
        for (const reminder of reminders ?? []) {
          if (!reminder.due_at) continue;
          try {
            const { data: subscriptions, error: subError } = await supabaseAdmin.from("push_subscriptions")
              .select("id,endpoint,p256dh,auth_key,expiration_time").eq("user_id", reminder.user_id);
            if (subError) throw subError;
            for (const subscription of subscriptions ?? []) {
              let { data: delivery } = await supabaseAdmin.from("reminder_deliveries").select("*")
                .eq("reminder_id", reminder.id).eq("subscription_id", subscription.id).eq("scheduled_for", reminder.due_at).maybeSingle();
              if (delivery?.status === "sent" || (delivery?.attempts ?? 0) >= 3) continue;
              if (!delivery) {
                const inserted = await supabaseAdmin.from("reminder_deliveries").insert({
                  reminder_id: reminder.id, subscription_id: subscription.id, scheduled_for: reminder.due_at,
                }).select().maybeSingle();
                if (inserted.error && inserted.error.code !== "23505") throw inserted.error;
                delivery = inserted.data ?? (await supabaseAdmin.from("reminder_deliveries").select("*")
                  .eq("reminder_id", reminder.id).eq("subscription_id", subscription.id).eq("scheduled_for", reminder.due_at).maybeSingle()).data;
              }
              if (!delivery || delivery.status === "sent" || delivery.attempts >= 3) continue;
              try {
                const payload = await buildPushPayload({
                  data: JSON.stringify({
                    reminderId: reminder.id,
                    title: `LifeRelay · ${reminder.title}`,
                    body: `Due ${new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(reminder.due_at))} (India time)`,
                  }),
                  options: { ttl: 300, urgency: "high" },
                }, {
                  endpoint: subscription.endpoint,
                  expirationTime: subscription.expiration_time,
                  keys: { p256dh: subscription.p256dh, auth: subscription.auth_key },
                }, { subject, publicKey: VAPID_PUBLIC_KEY, privateKey });
                const response = await fetch(subscription.endpoint, payload);
                if (response.ok) {
                  delivered += 1;
                  await supabaseAdmin.from("reminder_deliveries").update({ status: "sent", sent_at: now.toISOString(), attempts: delivery.attempts + 1, last_error: null }).eq("id", delivery.id);
                  await supabaseAdmin.from("push_subscriptions").update({ last_used_at: now.toISOString() }).eq("id", subscription.id);
                } else if (response.status === 404 || response.status === 410) {
                  await supabaseAdmin.from("push_subscriptions").delete().eq("id", subscription.id);
                } else {
                  failed += 1;
                  await supabaseAdmin.from("reminder_deliveries").update({ status: "failed", attempts: delivery.attempts + 1, last_error: `Push service returned ${response.status}` }).eq("id", delivery.id);
                }
              } catch (cause) {
                failed += 1;
                await supabaseAdmin.from("reminder_deliveries").update({ status: "failed", attempts: delivery.attempts + 1, last_error: cause instanceof Error ? cause.message.slice(0, 300) : "Push delivery failed" }).eq("id", delivery.id);
              }
            }
            const { data: attempts } = await supabaseAdmin.from("reminder_deliveries").select("status,attempts").eq("reminder_id", reminder.id).eq("scheduled_for", reminder.due_at);
            const finished = (attempts ?? []).every((attempt) => attempt.status === "sent" || attempt.attempts >= 3);
            if (finished) {
              await supabaseAdmin.from("reminders").update({ notified_at: now.toISOString(), last_notification_error: null }).eq("id", reminder.id).is("notified_at", null);
            }
          } catch (cause) {
            failed += 1;
            await supabaseAdmin.from("reminders").update({ last_notification_error: cause instanceof Error ? cause.message.slice(0, 300) : "Reminder delivery failed" }).eq("id", reminder.id);
          }
        }
        return Response.json({ ok: true, checked: reminders?.length ?? 0, delivered, failed });
      },
    },
  },
});
