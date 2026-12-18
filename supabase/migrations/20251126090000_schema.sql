create extension if not exists "pgcrypto";

create schema if not exists authenticative;

set check_function_bodies = off;

create or replace function authenticative.is_user_authenticated()
returns boolean
language sql
security definer
as $function$
  select array[(select auth.jwt()->>'aal')] <@ (
    select
      case
        when count(id) > 0 then array['aal2']
        else array['aal1', 'aal2']
      end as aal
    from auth.mfa_factors
    where (auth.uid() = user_id)
    and status = 'verified'
  );
$function$;

do $$
begin
    if not exists (select 1 from pg_type where typname = 'plan') then
        create type public.plan as enum ('starter', 'premium', 'enterprise');
    end if;
end
$$;

do $$
begin
    if not exists (select 1 from pg_type where typname = 'frequency') then
        create type public.frequency as enum ('monthly', 'annual');
    end if;
end
$$;

do $$
begin
    if not exists (select 1 from pg_type where typname = 'user_role') then
        create type public.user_role as enum ('admin', 'advisor', 'customer');
    end if;
end
$$;

create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  settings jsonb default '{}'::jsonb,
  plan plan,
  seats int,
  is_sso boolean not null default false,
  is_vip boolean not null default false,
  stripe_account_id text,
  billing_email text,
  billing_frequency frequency,
  billing_canceled_at timestamptz,
  billing_renewal_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.organizations enable row level security;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  fistname text,
  lastname text,
  phone text,
  marketing_preferences jsonb default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.profiles enable row level security;

create table if not exists public.organization_profiles (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  role user_role not null default 'customer',
  status text not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, profile_id)
);
alter table public.organization_profiles enable row level security;

create table if not exists public.applications (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  title text not null,
  description text,
  created_by uuid not null references public.profiles(id),
  owner_id uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.applications enable row level security;

create table if not exists public.files (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.applications(id) on delete cascade,
  uploaded_by uuid references public.profiles(id),
  file_name text not null,
  file_path text not null,
  metadata jsonb default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.files enable row level security;

create table if not exists public.application_invitations (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.applications(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  invited_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  unique (application_id, profile_id)
);
alter table public.application_invitations enable row level security;


insert into storage.buckets (id, name, public)
values ('files', 'files', false)
on conflict (id) do nothing;

create table if not exists public.organization_invitations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  email text not null,
  role user_role not null default 'customer',
  invited_by uuid not null references public.profiles(id),
  token text not null unique,
  expires_at timestamptz not null,
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_organization_invitations_token on public.organization_invitations(token);

create unique index if not exists idx_organization_invitations_pending_unique 
  on public.organization_invitations(organization_id, email) 
  where accepted_at is null;

alter table public.organization_invitations enable row level security;
