create or replace function public.create_organization(
  p_name text,
  p_admin_profile_id uuid,
  p_description text default null,
  p_stripe_account_id text default null,
  p_billing_email text default null,
  p_plan public.plan default null,
  p_billing_frequency public.frequency default null,
  p_billing_renewal_at timestamptz default null,
  p_seats int default 1,
  p_settings jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org_id uuid;
begin
  if p_name is null or trim(p_name) = '' then
    raise exception 'Organization name is required';
  end if;

  if p_admin_profile_id is null then
    raise exception 'Admin profile_id is required';
  end if;

  if not exists (select 1 from public.profiles where id = p_admin_profile_id) then
    raise exception 'Profile % not found. Create the profile first.', p_admin_profile_id;
  end if;

  insert into public.organizations (
    name,
    description,
    stripe_account_id,
    billing_email,
    plan,
    billing_frequency,
    billing_renewal_at,
    seats,
    settings
  )
  values (
    trim(p_name),
    p_description,
    p_stripe_account_id,
    coalesce(p_billing_email, (select email from public.profiles where id = p_admin_profile_id)),
    p_plan,
    p_billing_frequency,
    p_billing_renewal_at,
    coalesce(nullif(p_seats, 0), 1),
    coalesce(p_settings, '{}'::jsonb)
  )
  returning id into v_org_id;

  insert into public.organization_profiles (
    organization_id,
    profile_id,
    role,
    status
  )
  values (
    v_org_id,
    p_admin_profile_id,
    'admin'::public.user_role,
    'active'
  )
  on conflict (organization_id, profile_id)
  do update set role = 'admin'::public.user_role,
                status = 'active',
                updated_at = now();

  return v_org_id;
end;
$$;

grant execute on function public.create_organization(
  text, uuid, text, text, text, public.plan, public.frequency, timestamptz, int, jsonb
) to service_role;

grant execute on function public.create_organization(
  text, uuid, text, text, text, public.plan, public.frequency, timestamptz, int, jsonb
) to postgres;
