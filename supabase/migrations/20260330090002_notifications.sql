create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  application_id uuid not null references public.applications(id) on delete cascade,
  activity_log_id uuid not null references public.activity_logs(id) on delete cascade,
  action text not null,
  metadata jsonb not null default '{}'::jsonb,
  actor_id uuid not null references public.profiles(id) on delete cascade,
  actor_role text,
  participant_type text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.notifications enable row level security;

create index if not exists idx_notifications_user_created on public.notifications(user_id, created_at desc);
create index if not exists idx_notifications_user_unread on public.notifications(user_id, read_at) where read_at is null;
create unique index if not exists idx_notifications_activity_user on public.notifications(activity_log_id, user_id);

create policy notifications_select_own on public.notifications
for select
using (user_id = auth.uid());

create policy notifications_update_own on public.notifications
for update
using (user_id = auth.uid())
with check (user_id = auth.uid());

revoke insert, delete on public.notifications from authenticated;

create or replace function public.fan_out_notifications_from_activity_log()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if NEW.action not in (
    'application_updated',
    'file_upload',
    'participant_invited',
    'document_approved',
    'document_rejected',
    'required_docs_completed',
    'application_message'
  ) then
    return NEW;
  end if;

  insert into public.notifications (
    user_id,
    application_id,
    activity_log_id,
    action,
    metadata,
    actor_id,
    actor_role,
    participant_type
  )
  select distinct t.profile_id,
    NEW.application_id,
    NEW.id,
    NEW.action,
    coalesce(NEW.metadata, '{}'::jsonb),
    NEW.actor_id,
    NEW.actor_role,
    NEW.participant_type
  from (
    select op.profile_id
    from public.applications a
    join public.organization_profiles op on op.organization_id = a.organization_id
    where a.id = NEW.application_id
      and op.role in ('admin'::user_role, 'advisor'::user_role)
      and op.profile_id is distinct from NEW.actor_id
    union
    select ai.profile_id
    from public.application_invitations ai
    where ai.application_id = NEW.application_id
      and ai.profile_id is distinct from NEW.actor_id
      and (
        NEW.action not in ('document_approved', 'document_rejected')
        or coalesce(ai.participant_type, '') is distinct from 'customer'
      )
  ) t
  where t.profile_id is not null
  on conflict (activity_log_id, user_id) do nothing;

  return NEW;
end;
$$;

drop trigger if exists trg_fan_out_notifications_activity on public.activity_logs;
create trigger trg_fan_out_notifications_activity
after insert on public.activity_logs
for each row
execute function public.fan_out_notifications_from_activity_log();

create or replace function public.log_application_message_activity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor_role text;
  v_participant_type text;
begin
  select op.role::text into v_actor_role
  from public.applications a
  join public.organization_profiles op on op.organization_id = a.organization_id
    and op.profile_id = NEW.sender_id
  where a.id = NEW.application_id
  limit 1;

  select ai.participant_type into v_participant_type
  from public.application_invitations ai
  where ai.application_id = NEW.application_id
    and ai.profile_id = NEW.sender_id
  limit 1;

  insert into public.activity_logs (
    application_id,
    actor_id,
    actor_role,
    participant_type,
    action,
    metadata
  )
  values (
    NEW.application_id,
    NEW.sender_id,
    v_actor_role,
    v_participant_type,
    'application_message',
    jsonb_build_object(
      'message_id', NEW.id,
      'content_preview', left(NEW.content, 200)
    )
  );

  return NEW;
end;
$$;

drop trigger if exists trg_activity_application_messages on public.application_messages;
create trigger trg_activity_application_messages
after insert on public.application_messages
for each row
execute function public.log_application_message_activity();
