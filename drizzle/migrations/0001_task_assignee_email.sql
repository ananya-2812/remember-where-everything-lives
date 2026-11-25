ALTER TABLE public.tasks ADD COLUMN assignee_email text;
ALTER TABLE public.tasks ADD COLUMN emailed_at timestamptz;