create table if not exists public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.applications(id) on delete cascade,
  actor_id uuid not null references public.profiles(id) on delete cascade,
  actor_role text,
  participant_type text,
  action text not null,
  metadata jsonb default '{}'::jsonb,
  created_at timestamptz not null default now()
);
alter table public.activity_logs enable row level security;

create index if not exists idx_activity_logs_application_id on public.activity_logs(application_id);
create index if not exists idx_activity_logs_created_at on public.activity_logs(created_at desc);

create policy activity_logs_admin_select on public.activity_logs
for select
using (
  public.current_user_can_manage_application(
    activity_logs.application_id,
    array['admin']::user_role[],
    false
  )
);

create policy activity_logs_advisor_select on public.activity_logs
for select
using (
  public.current_user_can_manage_application(
    activity_logs.application_id,
    array['advisor']::user_role[],
    true
  )
);

create policy activity_logs_customer_select on public.activity_logs
for select
using (public.current_user_invited_to_application(activity_logs.application_id));
