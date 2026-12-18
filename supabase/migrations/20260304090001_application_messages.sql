create table if not exists public.application_messages (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.applications(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  content text not null,
  created_at timestamptz not null default now()
);
alter table public.application_messages enable row level security;

create index if not exists idx_application_messages_application_id on public.application_messages(application_id);
create index if not exists idx_application_messages_created_at on public.application_messages(created_at);

create policy application_messages_select on public.application_messages
for select
using (
  public.current_user_can_manage_application(application_id, array['admin']::user_role[], false)
  or public.current_user_can_manage_application(application_id, array['advisor']::user_role[], true)
  or public.current_user_invited_to_application(application_id)
);

create policy application_messages_insert on public.application_messages
for insert
with check (
  sender_id = auth.uid()
  and (
    public.current_user_can_manage_application(application_id, array['admin']::user_role[], false)
    or public.current_user_can_manage_application(application_id, array['advisor']::user_role[], true)
    or public.current_user_invited_to_application(application_id)
  )
);

create policy profiles_authenticated_select on public.profiles
for select
using (auth.uid() is not null);
