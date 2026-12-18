alter table public.profiles
  add column if not exists start_guide boolean not null default true;
