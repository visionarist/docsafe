-- Local development seed, applied by `supabase start` and `supabase db reset`.
-- Creates one confirmed admin user and a demo organization so you can log in
-- right away:
--
--   e-mail:    admin@docsafe.test
--   password:  docsafe-demo
--
-- Never run this against a production database.

do $$
declare
  v_user_id uuid := '00000000-0000-4000-8000-000000000001';
  v_email text := 'admin@docsafe.test';
begin
  if exists (select 1 from auth.users where id = v_user_id) then
    return;
  end if;

  -- The auth server expects empty strings, not NULLs, in its token columns.
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change
  )
  values (
    '00000000-0000-0000-0000-000000000000', v_user_id, 'authenticated',
    'authenticated', v_email,
    extensions.crypt('docsafe-demo', extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now(),
    '', '', '', ''
  );

  insert into auth.identities (
    id, user_id, provider_id, provider, identity_data,
    last_sign_in_at, created_at, updated_at
  )
  values (
    gen_random_uuid(), v_user_id, v_user_id::text, 'email',
    jsonb_build_object(
      'sub', v_user_id::text,
      'email', v_email,
      'email_verified', true,
      'phone_verified', false
    ),
    now(), now(), now()
  );

  -- The on_auth_user_created trigger has already inserted the profile row.
  update public.profiles
  set fistname = 'Demo', lastname = 'Admin'
  where id = v_user_id;

  perform public.create_organization(
    p_name => 'Demo Organization',
    p_admin_profile_id => v_user_id,
    p_plan => 'enterprise',
    p_seats => 10,
    p_settings => jsonb_build_object(
      'siren', '000000000',
      'address', '1 rue de la Démo',
      'zipcode', '75001',
      'city', 'Paris',
      'country', 'FR'
    )
  );
end;
$$;
