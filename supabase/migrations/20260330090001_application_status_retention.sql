alter table public.applications
  add column if not exists status text not null default 'open';

alter table public.applications
  add column if not exists retention_months integer null;

alter table public.applications
  add column if not exists archived_at timestamptz null;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'applications_status_check'
  ) then
    alter table public.applications
      add constraint applications_status_check
      check (status in ('open', 'archived'));
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'applications_retention_months_check'
  ) then
    alter table public.applications
      add constraint applications_retention_months_check
      check (retention_months is null or retention_months > 0);
  end if;
end $$;
