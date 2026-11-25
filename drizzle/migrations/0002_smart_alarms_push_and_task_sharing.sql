ALTER TABLE public.profiles ADD COLUMN email text;
UPDATE public.profiles p SET email = u.email FROM auth.users u WHERE u.id = p.id;
CREATE UNIQUE INDEX profiles_email_lower_unique ON public.profiles (lower(email)) WHERE email IS NOT NULL;

CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name, email)
  VALUES (new.id, coalesce(new.raw_user_meta_data->>'display_name', new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)), new.email);
  RETURN new;
END;
$$;

CREATE OR REPLACE FUNCTION public.protect_profile_email() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    SELECT email INTO NEW.email FROM auth.users WHERE id = NEW.id;
  ELSE
    NEW.email := OLD.email;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER protect_profile_email_trigger BEFORE INSERT OR UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.protect_profile_email();
REVOKE UPDATE ON public.profiles FROM authenticated;
GRANT UPDATE (display_name, language, voice_replies) ON public.profiles TO authenticated;

ALTER TABLE public.reminders
  ADD COLUMN notified_at timestamptz,
  ADD COLUMN completed_at timestamptz,
  ADD COLUMN dismissed_at timestamptz,
  ADD COLUMN notification_attempts integer NOT NULL DEFAULT 0,
  ADD COLUMN last_notification_error text;
CREATE INDEX reminders_due_pending_idx ON public.reminders (due_at) WHERE done = false AND dismissed_at IS NULL;

CREATE TABLE public.push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  endpoint text NOT NULL,
  p256dh text NOT NULL,
  auth_key text NOT NULL,
  expiration_time bigint,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz,
  UNIQUE (user_id, endpoint)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.push_subscriptions TO authenticated;
GRANT ALL ON public.push_subscriptions TO service_role;
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own push subscriptions" ON public.push_subscriptions FOR ALL TO authenticated
USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE TABLE public.reminder_deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reminder_id uuid NOT NULL REFERENCES public.reminders(id) ON DELETE CASCADE,
  subscription_id uuid NOT NULL REFERENCES public.push_subscriptions(id) ON DELETE CASCADE,
  scheduled_for timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed')),
  attempts integer NOT NULL DEFAULT 0,
  sent_at timestamptz,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (reminder_id, subscription_id, scheduled_for)
);
GRANT ALL ON public.reminder_deliveries TO service_role;
ALTER TABLE public.reminder_deliveries ENABLE ROW LEVEL SECURITY;
CREATE INDEX reminder_deliveries_retry_idx ON public.reminder_deliveries (status, attempts) WHERE status IN ('pending', 'failed');

ALTER TABLE public.tasks
  ADD COLUMN assignee_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN recipient_status text NOT NULL DEFAULT 'not_shared' CHECK (recipient_status IN ('not_shared', 'pending', 'accepted', 'rejected')),
  ADD COLUMN responded_at timestamptz;
CREATE INDEX tasks_assignee_user_idx ON public.tasks (assignee_user_id, recipient_status);

CREATE OR REPLACE FUNCTION public.link_task_assignee() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE linked_id uuid;
BEGIN
  IF TG_OP = 'INSERT' OR NEW.assignee_email IS DISTINCT FROM OLD.assignee_email THEN
    IF NEW.assignee_email IS NOT NULL THEN
      SELECT id INTO linked_id FROM public.profiles
      WHERE lower(email) = lower(trim(NEW.assignee_email)) LIMIT 1;
    ELSE
      linked_id := NULL;
    END IF;
    NEW.assignee_user_id := linked_id;
    NEW.recipient_status := CASE WHEN linked_id IS NULL THEN 'not_shared' ELSE 'pending' END;
    NEW.responded_at := NULL;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER link_task_assignee_trigger BEFORE INSERT OR UPDATE ON public.tasks
FOR EACH ROW EXECUTE FUNCTION public.link_task_assignee();

UPDATE public.tasks t
SET assignee_user_id = p.id, recipient_status = 'pending'
FROM public.profiles p
WHERE t.assignee_email IS NOT NULL AND lower(p.email) = lower(trim(t.assignee_email));

CREATE POLICY "assigned users can view tasks" ON public.tasks FOR SELECT TO authenticated
USING (auth.uid() = assignee_user_id);
CREATE POLICY "assigned users can update task progress" ON public.tasks FOR UPDATE TO authenticated
USING (auth.uid() = assignee_user_id) WITH CHECK (auth.uid() = assignee_user_id);

CREATE OR REPLACE FUNCTION public.restrict_assigned_task_updates() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() = OLD.assignee_user_id AND auth.uid() IS DISTINCT FROM OLD.user_id THEN
    IF NEW.title IS DISTINCT FROM OLD.title
      OR NEW.user_id IS DISTINCT FROM OLD.user_id
      OR NEW.assignee IS DISTINCT FROM OLD.assignee
      OR NEW.assignee_email IS DISTINCT FROM OLD.assignee_email
      OR NEW.assignee_user_id IS DISTINCT FROM OLD.assignee_user_id
      OR NEW.previous_assignee IS DISTINCT FROM OLD.previous_assignee
      OR NEW.due_date IS DISTINCT FROM OLD.due_date
      OR NEW.emailed_at IS DISTINCT FROM OLD.emailed_at
      OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'Assigned users can only update task progress and their response';
    END IF;
    IF NEW.recipient_status IS DISTINCT FROM OLD.recipient_status AND NEW.recipient_status NOT IN ('accepted', 'rejected') THEN
      RAISE EXCEPTION 'Invalid task response';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER restrict_assigned_task_updates_trigger BEFORE UPDATE ON public.tasks
FOR EACH ROW EXECUTE FUNCTION public.restrict_assigned_task_updates();