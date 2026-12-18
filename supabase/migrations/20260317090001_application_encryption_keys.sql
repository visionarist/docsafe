create table if not exists public.application_encryption_keys (
  application_id uuid primary key references public.applications(id) on delete cascade,
  encrypted_key text not null,
  created_at timestamptz not null default now()
);

alter table public.application_encryption_keys enable row level security;

create policy application_encryption_keys_select on public.application_encryption_keys
  for select
  using (
    exists (
      select 1 from public.applications a
      join public.organization_profiles op on op.organization_id = a.organization_id
      where a.id = application_encryption_keys.application_id
        and op.profile_id = auth.uid()
    )
    or exists (
      select 1 from public.application_invitations ai
      where ai.application_id = application_encryption_keys.application_id
        and ai.profile_id = auth.uid()
    )
  );

create policy application_encryption_keys_insert on public.application_encryption_keys
  for insert
  with check (
    exists (
      select 1 from public.applications a
      join public.organization_profiles op on op.organization_id = a.organization_id
      where a.id = application_encryption_keys.application_id
        and op.profile_id = auth.uid()
        and op.role in ('admin', 'advisor')
    )
  );
