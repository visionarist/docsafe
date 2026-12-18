create table if not exists public.organization_files (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  uploaded_by uuid references public.profiles(id),
  file_name text not null,
  file_path text not null,
  metadata jsonb default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.organization_files enable row level security;

create index if not exists idx_organization_files_organization_id on public.organization_files(organization_id);

create policy organization_files_admin_advisor_all on public.organization_files
for all
using (
  exists (
    select 1
    from public.organization_profiles op
    where op.organization_id = organization_files.organization_id
      and op.profile_id = auth.uid()
      and op.role in ('admin', 'advisor')
  )
)
with check (
  exists (
    select 1
    from public.organization_profiles op
    where op.organization_id = organization_files.organization_id
      and op.profile_id = auth.uid()
      and op.role in ('admin', 'advisor')
  )
);

create policy organization_files_customer_select on public.organization_files
for select
using (
  exists (
    select 1
    from public.organization_profiles op
    where op.organization_id = organization_files.organization_id
      and op.profile_id = auth.uid()
      and op.status = 'active'
  )
);
