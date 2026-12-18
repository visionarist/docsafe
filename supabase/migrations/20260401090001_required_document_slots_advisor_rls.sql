drop policy if exists required_document_slots_admin_select on public.required_document_slots;
drop policy if exists required_document_slots_admin_insert on public.required_document_slots;
drop policy if exists required_document_slots_admin_update on public.required_document_slots;
drop policy if exists required_document_slots_admin_delete on public.required_document_slots;

create policy required_document_slots_admin_advisor_select on public.required_document_slots
for select
using (
  exists (
    select 1
    from public.application_types at
    where at.id = required_document_slots.application_type_id
      and public.current_user_has_org_role(
        at.organization_id,
        array['admin', 'advisor']::user_role[]
      )
  )
);

create policy required_document_slots_admin_advisor_insert on public.required_document_slots
for insert
with check (
  exists (
    select 1
    from public.application_types at
    where at.id = required_document_slots.application_type_id
      and public.current_user_has_org_role(
        at.organization_id,
        array['admin', 'advisor']::user_role[]
      )
  )
);

create policy required_document_slots_admin_advisor_update on public.required_document_slots
for update
using (
  exists (
    select 1
    from public.application_types at
    where at.id = required_document_slots.application_type_id
      and public.current_user_has_org_role(
        at.organization_id,
        array['admin', 'advisor']::user_role[]
      )
  )
)
with check (
  exists (
    select 1
    from public.application_types at
    where at.id = required_document_slots.application_type_id
      and public.current_user_has_org_role(
        at.organization_id,
        array['admin', 'advisor']::user_role[]
      )
  )
);

create policy required_document_slots_admin_advisor_delete on public.required_document_slots
for delete
using (
  exists (
    select 1
    from public.application_types at
    where at.id = required_document_slots.application_type_id
      and public.current_user_has_org_role(
        at.organization_id,
        array['admin', 'advisor']::user_role[]
      )
  )
);
