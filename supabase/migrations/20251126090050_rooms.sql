create table if not exists public.rooms (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.applications(id) on delete cascade,
  room_type text not null check (room_type in ('required_documents', 'my_space', 'public_space', 'admin_space')),
  participant_id uuid references public.application_invitations(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (application_id, room_type, participant_id)
);
alter table public.rooms enable row level security;

create index if not exists idx_rooms_application_id on public.rooms(application_id);
create index if not exists idx_rooms_room_type on public.rooms(room_type);
create index if not exists idx_rooms_participant_id on public.rooms(participant_id);

create table if not exists public.required_document_slots (
  id uuid primary key default gen_random_uuid(),
  application_type_id uuid not null references public.application_types(id) on delete cascade,
  document_type text not null,
  is_global boolean not null default true,
  participant_type text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.required_document_slots enable row level security;

create index if not exists idx_required_document_slots_application_type_id on public.required_document_slots(application_type_id);

create table if not exists public.required_documents (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.applications(id) on delete cascade,
  slot_id uuid not null references public.required_document_slots(id) on delete cascade,
  file_id uuid references public.files(id) on delete set null,
  participant_id uuid references public.application_invitations(id) on delete cascade,
  status text not null default 'missing' check (status in ('missing', 'pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (application_id, slot_id, participant_id)
);
alter table public.required_documents enable row level security;

create index if not exists idx_required_documents_application_id on public.required_documents(application_id);
create index if not exists idx_required_documents_slot_id on public.required_documents(slot_id);
create index if not exists idx_required_documents_file_id on public.required_documents(file_id);
create index if not exists idx_required_documents_participant_id on public.required_documents(participant_id);

alter table public.files
  add column if not exists room_id uuid references public.rooms(id) on delete set null;

alter table public.folders
  add column if not exists room_id uuid references public.rooms(id) on delete set null;

create index if not exists idx_files_room_id on public.files(room_id);
create index if not exists idx_folders_room_id on public.folders(room_id);

create or replace function public.ensure_room_exists(
  p_application_id uuid,
  p_room_type text,
  p_participant_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room_id uuid;
begin
  select id into v_room_id
  from public.rooms
  where application_id = p_application_id
    and room_type = p_room_type
    and (p_participant_id is null and participant_id is null or participant_id = p_participant_id)
  limit 1;

  if v_room_id is null then
    insert into public.rooms (application_id, room_type, participant_id)
    values (p_application_id, p_room_type, p_participant_id)
    returning id into v_room_id;
  end if;

  return v_room_id;
end;
$$;

create or replace function public.ensure_my_space_room_for_participant()
returns trigger
language plpgsql
as $$
begin
  perform public.ensure_room_exists(
    NEW.application_id,
    'my_space',
    NEW.id
  );
  return NEW;
end;
$$;

drop trigger if exists ensure_my_space_room_for_participant on public.application_invitations;
create trigger ensure_my_space_room_for_participant
after insert on public.application_invitations
for each row
execute function public.ensure_my_space_room_for_participant();

create or replace function public.ensure_standard_rooms_for_application()
returns trigger
language plpgsql
as $$
begin
  perform public.ensure_room_exists(NEW.id, 'required_documents', null);
  perform public.ensure_room_exists(NEW.id, 'public_space', null);
  perform public.ensure_room_exists(NEW.id, 'admin_space', null);
  return NEW;
end;
$$;

drop trigger if exists ensure_standard_rooms_for_application on public.applications;
create trigger ensure_standard_rooms_for_application
after insert on public.applications
for each row
execute function public.ensure_standard_rooms_for_application();

do $$
declare
  app_record record;
  participant_record record;
begin
  for app_record in select id from public.applications loop
    perform public.ensure_room_exists(app_record.id, 'required_documents', null);
    perform public.ensure_room_exists(app_record.id, 'public_space', null);
    perform public.ensure_room_exists(app_record.id, 'admin_space', null);
    
    for participant_record in 
      select id from public.application_invitations 
      where application_id = app_record.id
    loop
      perform public.ensure_room_exists(app_record.id, 'my_space', participant_record.id);
    end loop;
  end loop;
end $$;

create policy rooms_admin_select on public.rooms
for select
using (
  exists (
    select 1
    from public.applications a
    join public.organization_profiles op on op.organization_id = a.organization_id
    where a.id = rooms.application_id
      and op.profile_id = auth.uid()
      and op.role = 'admin'
  )
);

create policy rooms_advisor_select on public.rooms
for select
using (
  exists (
    select 1
    from public.applications a
    join public.organization_profiles op on op.organization_id = a.organization_id
    where a.id = rooms.application_id
      and a.owner_id = auth.uid()
      and op.profile_id = auth.uid()
      and op.role = 'advisor'
  )
);

create policy rooms_customer_select on public.rooms
for select
using (
  (
    rooms.room_type = 'required_documents'
    or rooms.room_type = 'public_space'
    or (rooms.room_type = 'my_space' and rooms.participant_id in (
      select id from public.application_invitations
      where application_id = rooms.application_id
        and profile_id = auth.uid()
    ))
  )
  and exists (
    select 1
    from public.application_invitations ai
    where ai.application_id = rooms.application_id
      and ai.profile_id = auth.uid()
  )
);

create policy required_document_slots_admin_select on public.required_document_slots
for select
using (
  exists (
    select 1
    from public.application_types at
    join public.organization_profiles op on op.organization_id = at.organization_id
    where at.id = required_document_slots.application_type_id
      and op.profile_id = auth.uid()
      and op.role = 'admin'
  )
);

create policy required_document_slots_admin_insert on public.required_document_slots
for insert
with check (
  exists (
    select 1
    from public.application_types at
    join public.organization_profiles op on op.organization_id = at.organization_id
    where at.id = required_document_slots.application_type_id
      and op.profile_id = auth.uid()
      and op.role = 'admin'
  )
);

create policy required_document_slots_admin_update on public.required_document_slots
for update
using (
  exists (
    select 1
    from public.application_types at
    join public.organization_profiles op on op.organization_id = at.organization_id
    where at.id = required_document_slots.application_type_id
      and op.profile_id = auth.uid()
      and op.role = 'admin'
  )
)
with check (
  exists (
    select 1
    from public.application_types at
    join public.organization_profiles op on op.organization_id = at.organization_id
    where at.id = required_document_slots.application_type_id
      and op.profile_id = auth.uid()
      and op.role = 'admin'
  )
);

create policy required_document_slots_admin_delete on public.required_document_slots
for delete
using (
  exists (
    select 1
    from public.application_types at
    join public.organization_profiles op on op.organization_id = at.organization_id
    where at.id = required_document_slots.application_type_id
      and op.profile_id = auth.uid()
      and op.role = 'admin'
  )
);

drop policy if exists required_document_slots_customer_select on public.required_document_slots;

create policy required_document_slots_customer_select on public.required_document_slots
for select
using (
  exists (
    select 1
    from public.applications a
    join public.application_invitations ai on ai.application_id = a.id
    where a.application_type_id = required_document_slots.application_type_id
      and ai.profile_id = auth.uid()
      and (
        required_document_slots.is_global = true
        or required_document_slots.participant_type = ai.participant_type
      )
  )
);

create policy required_documents_admin_select on public.required_documents
for select
using (
  exists (
    select 1
    from public.required_document_slots rds
    join public.application_types at on at.id = rds.application_type_id
    join public.organization_profiles op on op.organization_id = at.organization_id
    where rds.id = required_documents.slot_id
      and op.profile_id = auth.uid()
      and op.role = 'admin'
  )
);

create policy required_documents_admin_insert on public.required_documents
for insert
with check (
  exists (
    select 1
    from public.required_document_slots rds
    join public.application_types at on at.id = rds.application_type_id
    join public.organization_profiles op on op.organization_id = at.organization_id
    where rds.id = required_documents.slot_id
      and op.profile_id = auth.uid()
      and op.role = 'admin'
  )
  and required_documents.file_id is not null
);

create policy required_documents_admin_update on public.required_documents
for update
using (
  exists (
    select 1
    from public.required_document_slots rds
    join public.application_types at on at.id = rds.application_type_id
    join public.organization_profiles op on op.organization_id = at.organization_id
    where rds.id = required_documents.slot_id
      and op.profile_id = auth.uid()
      and op.role = 'admin'
  )
)
with check (
  exists (
    select 1
    from public.required_document_slots rds
    join public.application_types at on at.id = rds.application_type_id
    join public.organization_profiles op on op.organization_id = at.organization_id
    where rds.id = required_documents.slot_id
      and op.profile_id = auth.uid()
      and op.role = 'admin'
  )
);

drop policy if exists required_documents_customer_select on public.required_documents;

create policy required_documents_customer_select on public.required_documents
for select
using (
  exists (
    select 1
    from public.application_invitations ai
    where ai.application_id = required_documents.application_id
      and ai.profile_id = auth.uid()
      and (
        required_documents.participant_id is null
        or required_documents.participant_id = ai.id
      )
  )
);

create policy required_documents_customer_insert on public.required_documents
for insert
with check (
  (
    required_documents.participant_id in (
      select ai.id from public.application_invitations ai
      join public.applications a on a.id = ai.application_id
      join public.required_document_slots rds on rds.application_type_id = a.application_type_id
      where rds.id = required_documents.slot_id
        and ai.profile_id = auth.uid()
    )
  )
  or (
    required_documents.participant_id is null
    and exists (
      select 1
      from public.required_document_slots rds
      join public.applications a on a.application_type_id = rds.application_type_id
      join public.application_invitations ai on ai.application_id = a.id
      where rds.id = required_documents.slot_id
        and ai.profile_id = auth.uid()
        and rds.is_global = true
    )
  )
  and required_documents.file_id is not null
);

create policy required_documents_customer_update on public.required_documents
for update
using (
  required_documents.participant_id in (
    select ai.id from public.application_invitations ai
    join public.applications a on a.id = ai.application_id
    join public.required_document_slots rds on rds.application_type_id = a.application_type_id
    where rds.id = required_documents.slot_id
      and ai.profile_id = auth.uid()
  )
)
with check (
  required_documents.participant_id in (
    select ai.id from public.application_invitations ai
    join public.applications a on a.id = ai.application_id
    join public.required_document_slots rds on rds.application_type_id = a.application_type_id
    where rds.id = required_documents.slot_id
      and ai.profile_id = auth.uid()
  )
  and status in ('missing', 'pending')
);

drop policy if exists files_customer_select on public.files;

create policy files_customer_select on public.files
for select
using (
  exists (
    select 1
    from public.application_invitations ai
    where ai.application_id = files.application_id
      and ai.profile_id = auth.uid()
      and (
        files.room_id is null
        or exists (
          select 1
          from public.rooms r
          where r.id = files.room_id
            and r.application_id = files.application_id
            and (
              r.room_type = 'required_documents'
              or r.room_type = 'public_space'
              or (r.room_type = 'my_space' and r.participant_id = ai.id)
            )
        )
      )
  )
);

drop policy if exists files_upload on public.files;
create policy files_upload on public.files
for insert
with check (
  files.uploaded_by = auth.uid()
  and (
    exists (
      select 1
      from public.applications a
      join public.organization_profiles op on op.organization_id = a.organization_id
      where a.id = files.application_id
        and op.profile_id = auth.uid()
        and op.role = 'admin'
    )
    or exists (
      select 1
      from public.applications a
      join public.organization_profiles op on op.organization_id = a.organization_id
      where a.id = files.application_id
        and a.owner_id = auth.uid()
        and op.profile_id = auth.uid()
        and op.role = 'advisor'
    )
    or (
      files.room_id is null
      and exists (
        select 1
        from public.application_invitations ai
        where ai.application_id = files.application_id
          and ai.profile_id = auth.uid()
      )
    )
    or (
      files.room_id is not null
      and exists (
        select 1
        from public.rooms r
        where r.id = files.room_id
          and (
            r.room_type = 'public_space'
            or (r.room_type = 'my_space' and r.participant_id in (
              select id from public.application_invitations
              where application_id = r.application_id
                and profile_id = auth.uid()
            ))
            or (r.room_type = 'required_documents' and exists (
              select 1
              from public.application_invitations ai
              where ai.application_id = r.application_id
                and ai.profile_id = auth.uid()
            ))
          )
      )
    )
  )
);

drop policy if exists folders_customer_select on public.folders;
create policy folders_customer_select on public.folders
for select
using (
  (
    folders.room_id is null
    and exists (
      select 1
      from public.application_invitations ai
      where ai.application_id = folders.application_id
        and ai.profile_id = auth.uid()
    )
  )
  or (
    folders.room_id is not null
    and exists (
      select 1
      from public.rooms r
      where r.id = folders.room_id
        and (
          r.room_type = 'required_documents'
          or r.room_type = 'public_space'
          or (r.room_type = 'my_space' and r.participant_id in (
            select id from public.application_invitations
            where application_id = r.application_id
              and profile_id = auth.uid()
          ))
        )
        and exists (
          select 1
          from public.application_invitations ai
          where ai.application_id = r.application_id
            and ai.profile_id = auth.uid()
        )
    )
  )
);

drop policy if exists folders_insert on public.folders;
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
    or (
      folders.room_id is null
      and exists (
        select 1
        from public.application_invitations ai
        where ai.application_id = folders.application_id
          and ai.profile_id = auth.uid()
      )
    )
    or (
      folders.room_id is not null
      and exists (
        select 1
        from public.rooms r
        where r.id = folders.room_id
          and (
            r.room_type = 'public_space'
            or (r.room_type = 'my_space' and r.participant_id in (
              select id from public.application_invitations
              where application_id = r.application_id
                and profile_id = auth.uid()
            ))
          )
      )
    )
  )
);
