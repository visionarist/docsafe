create table if not exists public.folders (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.applications(id) on delete cascade,
  name text not null,
  parent_id uuid references public.folders(id) on delete cascade,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (application_id, parent_id, name)
);
alter table public.folders enable row level security;

alter table public.files
  add column if not exists folder_id uuid references public.folders(id) on delete set null;

create index if not exists idx_folders_application_id on public.folders(application_id);
create index if not exists idx_folders_parent_id on public.folders(parent_id);
create index if not exists idx_files_folder_id on public.files(folder_id);

create policy folders_admin_select on public.folders
for select
using (
  exists (
    select 1
    from public.applications a
    join public.organization_profiles op on op.organization_id = a.organization_id
    where a.id = folders.application_id
      and op.profile_id = auth.uid()
      and op.role = 'admin'
  )
);

create policy folders_advisor_select on public.folders
for select
using (
  exists (
    select 1
    from public.applications a
    join public.organization_profiles op on op.organization_id = a.organization_id
    where a.id = folders.application_id
      and a.owner_id = auth.uid()
      and op.profile_id = auth.uid()
      and op.role = 'advisor'
  )
);

create policy folders_customer_select on public.folders
for select
using (
  exists (
    select 1
    from public.application_invitations ai
    where ai.application_id = folders.application_id
      and ai.profile_id = auth.uid()
  )
);

create policy folders_insert on public.folders
for insert
with check (
  folders.created_by = auth.uid()
  and (
    exists (
      select 1
      from public.applications a
      join public.organization_profiles op on op.organization_id = a.organization_id
      where a.id = folders.application_id
        and op.profile_id = auth.uid()
        and op.role = 'admin'
    )
    or exists (
      select 1
      from public.applications a
      join public.organization_profiles op on op.organization_id = a.organization_id
      where a.id = folders.application_id
        and a.owner_id = auth.uid()
        and op.profile_id = auth.uid()
        and op.role = 'advisor'
    )
    or exists (
      select 1
      from public.application_invitations ai
      where ai.application_id = folders.application_id
        and ai.profile_id = auth.uid()
    )
  )
);

create policy folders_admin_update on public.folders
for update
using (
  exists (
    select 1
    from public.applications a
    join public.organization_profiles op on op.organization_id = a.organization_id
    where a.id = folders.application_id
      and op.profile_id = auth.uid()
      and op.role = 'admin'
  )
)
with check (
  exists (
    select 1
    from public.applications a
    join public.organization_profiles op on op.organization_id = a.organization_id
    where a.id = folders.application_id
      and op.profile_id = auth.uid()
      and op.role = 'admin'
  )
);

create policy folders_advisor_update on public.folders
for update
using (
  exists (
    select 1
    from public.applications a
    join public.organization_profiles op on op.organization_id = a.organization_id
    where a.id = folders.application_id
      and a.owner_id = auth.uid()
      and op.profile_id = auth.uid()
      and op.role = 'advisor'
  )
)
with check (
  exists (
    select 1
    from public.applications a
    join public.organization_profiles op on op.organization_id = a.organization_id
    where a.id = folders.application_id
      and a.owner_id = auth.uid()
      and op.profile_id = auth.uid()
      and op.role = 'advisor'
  )
);

create policy folders_admin_delete on public.folders
for delete
using (
  exists (
    select 1
    from public.applications a
    join public.organization_profiles op on op.organization_id = a.organization_id
    where a.id = folders.application_id
      and op.profile_id = auth.uid()
      and op.role = 'admin'
  )
);

create policy folders_advisor_delete on public.folders
for delete
using (
  exists (
    select 1
    from public.applications a
    join public.organization_profiles op on op.organization_id = a.organization_id
    where a.id = folders.application_id
      and a.owner_id = auth.uid()
      and op.profile_id = auth.uid()
      and op.role = 'advisor'
  )
);