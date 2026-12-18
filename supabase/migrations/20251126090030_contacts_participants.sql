create table if not exists public.contacts (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  firstname text,
  lastname text,
  phone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.contacts enable row level security;

create table if not exists public.organization_contacts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  contact_id uuid not null references public.contacts(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (organization_id, contact_id)
);
alter table public.organization_contacts enable row level security;

alter table public.application_invitations 
  add column if not exists contact_id uuid references public.contacts(id) on delete set null,
  add column if not exists participant_type text;

create index if not exists idx_application_invitations_contact_id on public.application_invitations(contact_id);
create index if not exists idx_application_invitations_participant_type on public.application_invitations(participant_type);
create index if not exists idx_organization_contacts_organization_id on public.organization_contacts(organization_id);
create index if not exists idx_organization_contacts_contact_id on public.organization_contacts(contact_id);

create policy contacts_admin_advisor_select on public.contacts
for select
using (
  exists (
    select 1
    from public.organization_contacts oc
    join public.organization_profiles op on op.organization_id = oc.organization_id
    where oc.contact_id = contacts.id
      and op.profile_id = auth.uid()
      and op.role in ('admin', 'advisor')
  )
);

create policy contacts_admin_advisor_insert on public.contacts
for insert
with check (
  exists (
    select 1
    from public.organization_profiles op
    where op.profile_id = auth.uid()
      and op.role in ('admin', 'advisor')
  )
);

create policy contacts_admin_advisor_update on public.contacts
for update
using (
  exists (
    select 1
    from public.organization_contacts oc
    join public.organization_profiles op on op.organization_id = oc.organization_id
    where oc.contact_id = contacts.id
      and op.profile_id = auth.uid()
      and op.role in ('admin', 'advisor')
  )
)
with check (
  exists (
    select 1
    from public.organization_contacts oc
    join public.organization_profiles op on op.organization_id = oc.organization_id
    where oc.contact_id = contacts.id
      and op.profile_id = auth.uid()
      and op.role in ('admin', 'advisor')
  )
);

create policy contacts_admin_advisor_delete on public.contacts
for delete
using (
  exists (
    select 1
    from public.organization_contacts oc
    join public.organization_profiles op on op.organization_id = oc.organization_id
    where oc.contact_id = contacts.id
      and op.profile_id = auth.uid()
      and op.role in ('admin', 'advisor')
  )
);

create policy organization_contacts_admin_advisor_select on public.organization_contacts
for select
using (
  public.current_user_has_org_role(
    organization_contacts.organization_id,
    array['admin', 'advisor']::user_role[]
  )
);

create policy organization_contacts_admin_advisor_insert on public.organization_contacts
for insert
with check (
  public.current_user_has_org_role(
    organization_contacts.organization_id,
    array['admin', 'advisor']::user_role[]
  )
);

create policy organization_contacts_admin_advisor_delete on public.organization_contacts
for delete
using (
  public.current_user_has_org_role(
    organization_contacts.organization_id,
    array['admin', 'advisor']::user_role[]
  )
);
