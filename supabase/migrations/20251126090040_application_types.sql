create table if not exists public.application_types (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  category text not null,
  name text not null,
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, category, name)
);
alter table public.application_types enable row level security;

alter table public.applications
  add column if not exists application_type_id uuid references public.application_types(id) on delete set null;

create index if not exists idx_application_types_organization_id on public.application_types(organization_id);
create index if not exists idx_applications_application_type_id on public.applications(application_type_id);

create policy application_types_admin_advisor_select on public.application_types
for select
using (
  public.current_user_has_org_role(
    application_types.organization_id,
    array['admin', 'advisor']::user_role[]
  )
);

create policy application_types_admin_advisor_insert on public.application_types
for insert
with check (
  public.current_user_has_org_role(
    application_types.organization_id,
    array['admin', 'advisor']::user_role[]
  )
);

create policy application_types_admin_advisor_update on public.application_types
for update
using (
  public.current_user_has_org_role(
    application_types.organization_id,
    array['admin', 'advisor']::user_role[]
  )
)
with check (
  public.current_user_has_org_role(
    application_types.organization_id,
    array['admin', 'advisor']::user_role[]
  )
);

create policy application_types_admin_advisor_delete on public.application_types
for delete
using (
  public.current_user_has_org_role(
    application_types.organization_id,
    array['admin', 'advisor']::user_role[]
  )
);

create or replace function public.create_default_application_types_for_org()
returns trigger
language plpgsql
as $$
begin
  insert into public.application_types (organization_id, category, name, description)
  values
    (NEW.id, 'Real Estate', 'Renting', null),
    (NEW.id, 'Real Estate', 'Selling transaction', null),
    (NEW.id, 'Architecture', 'Construction', null),
    (NEW.id, 'Architecture', 'Refurbishment', null),
    (NEW.id, 'Notary', 'Real Estate transaction', null),
    (NEW.id, 'Notary', 'Inheritance', null),
    (NEW.id, 'Notary', 'Will', null),
    (NEW.id, 'Notary', 'Wedding', null),
    (NEW.id, 'Notary', 'Donation & Transfer', null),
    (NEW.id, 'HR', 'Employee Onboarding', null),
    (NEW.id, 'Digital Safe', 'Digital Safe for everyday use', null),
    (NEW.id, 'Other', 'Start-from-scratch application', null);

  return NEW;
end;
$$;

drop trigger if exists create_default_application_types_for_org on public.organizations;

create trigger create_default_application_types_for_org
after insert on public.organizations
for each row
execute function public.create_default_application_types_for_org();
