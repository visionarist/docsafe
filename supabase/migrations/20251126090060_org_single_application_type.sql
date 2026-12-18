create or replace function public.create_default_application_types_for_org()
returns trigger
language plpgsql
as $$
begin
  insert into public.application_types (organization_id, category, name, description)
  values (NEW.id, 'Basic', 'Basic Application', null);

  return NEW;
end;
$$;
