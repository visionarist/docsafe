create or replace function public.log_activity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor_id uuid;
  v_actor_role text;
  v_participant_type text;
  v_application_id uuid;
  v_action text;
  v_metadata jsonb;
  v_changes text[];
  v_file_name text;
  v_document_type text;
begin
  v_actor_id := auth.uid();
  if v_actor_id is null and TG_TABLE_NAME = 'application_invitations' then
    select ai.invited_by into v_actor_id from public.application_invitations ai where ai.id = NEW.id limit 1;
  end if;
  if v_actor_id is null then
    return coalesce(NEW, OLD);
  end if;

  if TG_TABLE_NAME = 'applications' then
    v_application_id := NEW.id;
    v_action := 'application_updated';
    v_changes := array[]::text[];
    if OLD.title is distinct from NEW.title then
      v_changes := array_append(v_changes, 'title');
    end if;
    if OLD.description is distinct from NEW.description then
      v_changes := array_append(v_changes, 'description');
    end if;
    v_metadata := jsonb_build_object(
      'title', coalesce(NEW.title, OLD.title),
      'changes', to_jsonb(v_changes),
      'old_title', case when OLD.title is distinct from NEW.title then OLD.title else null end,
      'new_title', case when OLD.title is distinct from NEW.title then NEW.title else null end,
      'old_description', case when OLD.description is distinct from NEW.description then OLD.description else null end,
      'new_description', case when OLD.description is distinct from NEW.description then NEW.description else null end
    );

  elsif TG_TABLE_NAME = 'files' then
    v_application_id := NEW.application_id;
    v_action := 'file_upload';
    v_metadata := jsonb_build_object(
      'file_count', 1,
      'file_name', NEW.file_name,
      'is_required_document', exists (
        select 1 from public.rooms r where r.id = NEW.room_id and r.room_type = 'required_documents'
      )
    );

  elsif TG_TABLE_NAME = 'application_invitations' and TG_OP = 'INSERT' then
    v_application_id := NEW.application_id;
    v_action := 'participant_invited';
    select p.email into v_file_name from public.profiles p where p.id = NEW.profile_id limit 1;
    v_metadata := jsonb_build_object(
      'invitee_id', NEW.profile_id,
      'invitee_email', coalesce(v_file_name, ''),
      'participant_type', NEW.participant_type
    );

  elsif TG_TABLE_NAME = 'required_documents' then
    if TG_OP = 'UPDATE' and OLD.status is distinct from NEW.status
       and NEW.status in ('approved', 'rejected') and NEW.file_id is not null then
      v_application_id := NEW.application_id;
      v_action := case when NEW.status = 'approved' then 'document_approved' else 'document_rejected' end;
      select f.file_name into v_file_name
      from public.files f where f.id = NEW.file_id limit 1;
      select rds.document_type into v_document_type
      from public.required_document_slots rds where rds.id = NEW.slot_id limit 1;
      v_metadata := jsonb_build_object(
        'file_name', coalesce(v_file_name, ''),
        'document_type', coalesce(v_document_type, ''),
        'status', NEW.status
      );
    elsif (TG_OP = 'INSERT' or (TG_OP = 'UPDATE' and OLD.file_id is distinct from NEW.file_id))
          and NEW.file_id is not null and NEW.participant_id is not null then
      declare
        v_slot_count int;
        v_filled_count int;
        v_app_type_id uuid;
        v_ptype text;
      begin
        select a.application_type_id into v_app_type_id
        from public.applications a where a.id = NEW.application_id;
        if v_app_type_id is null then
          return coalesce(NEW, OLD);
        end if;
        select ai.participant_type into v_ptype
        from public.application_invitations ai where ai.id = NEW.participant_id;
        select count(*) into v_slot_count from public.required_document_slots rds
        where rds.application_type_id = v_app_type_id
          and (rds.participant_type is null or rds.participant_type = v_ptype);
        select count(*) into v_filled_count from public.required_documents rd
        where rd.application_id = NEW.application_id and rd.participant_id = NEW.participant_id and rd.file_id is not null;
        if v_slot_count > 0 and v_slot_count = v_filled_count then
          v_application_id := NEW.application_id;
          v_action := 'required_docs_completed';
          v_metadata := jsonb_build_object('slot_count', v_slot_count);
        else
          return coalesce(NEW, OLD);
        end if;
      end;
    else
      return coalesce(NEW, OLD);
    end if;

  else
    return coalesce(NEW, OLD);
  end if;

  -- Get actor role
  select op.role::text into v_actor_role
  from public.applications a
  join public.organization_profiles op on op.organization_id = a.organization_id and op.profile_id = v_actor_id
  where a.id = v_application_id
  limit 1;

  -- Get participant type
  select ai.participant_type into v_participant_type
  from public.application_invitations ai
  where ai.application_id = v_application_id and ai.profile_id = v_actor_id
  limit 1;

  insert into public.activity_logs (application_id, actor_id, actor_role, participant_type, action, metadata)
  values (v_application_id, v_actor_id, v_actor_role, v_participant_type, v_action, v_metadata);

  return coalesce(NEW, OLD);
end;
$$;

-- Applications trigger
drop trigger if exists trg_activity_applications on public.applications;
create trigger trg_activity_applications
after update on public.applications
for each row
when (OLD.title is distinct from NEW.title or OLD.description is distinct from NEW.description)
execute function public.log_activity();

-- Files trigger
drop trigger if exists trg_activity_files on public.files;
create trigger trg_activity_files
after insert on public.files
for each row
execute function public.log_activity();

-- Required documents
drop trigger if exists trg_activity_required_documents on public.required_documents;
create trigger trg_activity_required_documents
after insert or update of file_id, status on public.required_documents
for each row
execute function public.log_activity();

-- Participant invited to application
drop trigger if exists trg_activity_application_invitations on public.application_invitations;
create trigger trg_activity_application_invitations
after insert on public.application_invitations
for each row
execute function public.log_activity();
