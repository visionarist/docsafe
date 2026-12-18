create or replace function public.current_user_has_org_role(org_id uuid, roles user_role[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.organization_profiles op
    where op.organization_id = org_id
      and op.profile_id = auth.uid()
      and (roles is null or op.role = any(roles))
  );
$$;

create or replace function public.current_user_shares_org_with_profile(
  target_profile_id uuid,
  user_roles user_role[],
  target_roles user_role[] default null
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.organization_profiles op_self
    join public.organization_profiles op_target
      on op_self.organization_id = op_target.organization_id
    where op_self.profile_id = auth.uid()
      and op_self.role = any(user_roles)
      and op_target.profile_id = target_profile_id
      and (target_roles is null or op_target.role = any(target_roles))
  );
$$;

create or replace function public.current_user_invited_to_application(app_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.application_invitations ai
    where ai.application_id = app_id
      and ai.profile_id = auth.uid()
  );
$$;

create or replace function public.current_user_can_manage_application(
  app_id uuid,
  roles user_role[],
  require_owner boolean default false
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  with app as (
    select organization_id, owner_id
    from public.applications
    where id = app_id
  )
  select exists (
    select 1
    from app
    where public.current_user_has_org_role(organization_id, roles)
      and (not require_owner or owner_id = auth.uid())
  );
$$;

create policy applications_admin_select on public.applications
for select
using (
  public.current_user_can_manage_application(
    applications.id,
    array['admin']::user_role[],
    false
  )
);

create policy applications_advisor_select on public.applications
for select
using (
  public.current_user_can_manage_application(
    applications.id,
    array['advisor']::user_role[],
    true
  )
);

create policy applications_customer_select on public.applications
for select
using (public.current_user_invited_to_application(applications.id));

create policy applications_admin_advisor_insert on public.applications
for insert
with check (
  applications.created_by = auth.uid()
  and exists (
    select 1
    from public.organization_profiles op
    where op.organization_id = applications.organization_id
      and op.profile_id = auth.uid()
      and op.role in ('admin', 'advisor')
  )
  and exists (
    select 1
    from public.organization_profiles op_owner
    where op_owner.organization_id = applications.organization_id
      and op_owner.profile_id = applications.owner_id
      and op_owner.role in ('admin', 'advisor')
  )
);

create policy applications_admin_update on public.applications
for update
using (
  public.current_user_can_manage_application(
    applications.id,
    array['admin']::user_role[],
    false
  )
)
with check (
  public.current_user_can_manage_application(
    applications.id,
    array['admin']::user_role[],
    false
  )
);

create policy applications_advisor_update on public.applications
for update
using (
  public.current_user_can_manage_application(
    applications.id,
    array['advisor']::user_role[],
    true
  )
)
with check (
  public.current_user_can_manage_application(
    applications.id,
    array['advisor']::user_role[],
    true
  )
);

create policy files_admin_select on public.files
for select
using (
  exists (
    select 1
    from public.applications a
    join public.organization_profiles op on op.organization_id = a.organization_id
    where a.id = files.application_id
      and op.profile_id = auth.uid()
      and op.role = 'admin'
  )
);

create policy files_advisor_select on public.files
for select
using (
  exists (
    select 1
    from public.applications a
    join public.organization_profiles op on op.organization_id = a.organization_id
    where a.id = files.application_id
      and a.owner_id = auth.uid()
      and op.profile_id = auth.uid()
      and op.role = 'advisor'
  )
);

create policy files_customer_select on public.files
for select
using (
  exists (
    select 1
    from public.application_invitations ai
    where ai.application_id = files.application_id
      and ai.profile_id = auth.uid()
  )
);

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
    or exists (
      select 1
      from public.application_invitations ai
      where ai.application_id = files.application_id
        and ai.profile_id = auth.uid()
    )
  )
);

create policy application_invitations_admin_select on public.application_invitations
for select
using (
  public.current_user_can_manage_application(
    application_invitations.application_id,
    array['admin']::user_role[],
    false
  )
);

create policy application_invitations_advisor_select on public.application_invitations
for select
using (
  public.current_user_can_manage_application(
    application_invitations.application_id,
    array['advisor']::user_role[],
    true
  )
);

create policy application_invitations_customer_select on public.application_invitations
for select
using (application_invitations.profile_id = auth.uid());

create policy application_invitations_admin_advisor_insert on public.application_invitations
for insert
with check (
  application_invitations.invited_by = auth.uid()
  and (
    public.current_user_can_manage_application(
      application_invitations.application_id,
      array['admin']::user_role[],
      false
    )
    or public.current_user_can_manage_application(
      application_invitations.application_id,
      array['advisor']::user_role[],
      true
    )
  )
);

create policy organization_profiles_self_select on public.organization_profiles
for select
using (organization_profiles.profile_id = auth.uid());

create policy organization_profiles_admin_select on public.organization_profiles
for select
using (
  public.current_user_has_org_role(
    organization_profiles.organization_id,
    array['admin', 'advisor']::user_role[]
  )
);


create policy organization_profiles_admin_insert on public.organization_profiles
for insert
with check (
  organization_profiles.role in ('advisor', 'customer')
  and public.current_user_has_org_role(
    organization_profiles.organization_id,
    array['admin', 'advisor']::user_role[]
  )
);

create policy profiles_self_select on public.profiles
for select
using (profiles.id = auth.uid());

create policy profiles_select on public.profiles
for select
using (
  public.current_user_shares_org_with_profile(
    profiles.id,
    array['admin', 'advisor']::user_role[],
    null
  )
);

create policy profiles_advisor_customer_select on public.profiles
for select
using (
  public.current_user_shares_org_with_profile(
    profiles.id,
    array['advisor']::user_role[],
    array['customer']::user_role[]
  )
);

create policy profiles_self_update on public.profiles
for update
using (profiles.id = auth.uid())
with check (profiles.id = auth.uid());

create policy storage_files_insert on storage.objects
for insert
with check (
  storage.objects.bucket_id = 'files'
  and storage.objects.owner = auth.uid()
  and storage.objects.name like auth.uid() || '/%'
);

create policy storage_files_select on storage.objects
for select
using (
  storage.objects.bucket_id = 'files'
  and exists (
    select 1
    from public.files f
    where f.file_path = storage.objects.name
      and (
        public.current_user_can_manage_application(
          f.application_id,
          array['admin']::user_role[],
          false
        )
        or public.current_user_can_manage_application(
          f.application_id,
          array['advisor']::user_role[],
          true
        )
        or public.current_user_invited_to_application(f.application_id)
      )
  )
);

create policy storage_files_delete on storage.objects
for delete
using (
  storage.objects.bucket_id = 'files'
  and exists (
    select 1
    from public.files f
    where f.file_path = storage.objects.name
      and (
        public.current_user_can_manage_application(
          f.application_id,
          array['admin']::user_role[],
          false
        )
        or public.current_user_can_manage_application(
          f.application_id,
          array['advisor']::user_role[],
          true
        )
        or (public.current_user_invited_to_application(f.application_id)
            and f.uploaded_by = auth.uid())
      )
  )
);

create policy organizations_admin_select on public.organizations
for select
using (
  public.current_user_has_org_role(
    organizations.id,
    array['admin']::user_role[]
  )
);

create policy organizations_advisor_select on public.organizations
for select
using (
  public.current_user_has_org_role(
    organizations.id,
    array['advisor']::user_role[]
  )
);

create policy organizations_customer_select on public.organizations
for select
using (
  public.current_user_has_org_role(
    organizations.id,
    array['customer']::user_role[]
  )
);

create policy organizations_admin_update on public.organizations
for update
using (
  public.current_user_has_org_role(
    organizations.id,
    array['admin']::user_role[]
  )
)
with check (
  public.current_user_has_org_role(
    organizations.id,
    array['admin']::user_role[]
  )
);

create policy organizations_advisor_update on public.organizations
for update
using (
  public.current_user_has_org_role(
    organizations.id,
    array['advisor']::user_role[]
  )
)
with check (
  public.current_user_has_org_role(
    organizations.id,
    array['advisor']::user_role[]
  )
);

-- Organization invitations RLS policies
create policy organization_invitations_select on public.organization_invitations
for select
using (
  public.current_user_has_org_role(
    organization_invitations.organization_id,
    array['admin', 'advisor']::user_role[]
  )
);

-- Allow users to read invitations sent to their email (for accepting)
create policy organization_invitations_email_select on public.organization_invitations
for select
using (
  exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.email = organization_invitations.email
  )
);

create policy organization_invitations_insert on public.organization_invitations
for insert
with check (
  organization_invitations.invited_by = auth.uid()
  and organization_invitations.role in ('advisor', 'customer')
  and public.current_user_has_org_role(
    organization_invitations.organization_id,
    array['admin', 'advisor']::user_role[]
  )
);

-- Allow updating accepted_at when accepting invitation
create policy organization_invitations_update_accept on public.organization_invitations
for update
using (
  organization_invitations.accepted_at is null
  and organization_invitations.expires_at > now()
  and exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.email = organization_invitations.email
  )
)
with check (
  organization_invitations.accepted_at is not null
);

create policy organization_invitations_delete on public.organization_invitations
for delete
using (
  organization_invitations.accepted_at is null
  and public.current_user_has_org_role(
    organization_invitations.organization_id,
    array['admin', 'advisor']::user_role[]
  )
);

create policy applications_admin_advisor_delete on public.applications for delete using (
  public.current_user_can_manage_application(
    applications.id,
    array ['admin']::user_role [],
    false
  )
  or public.current_user_can_manage_application(
    applications.id,
    array ['advisor']::user_role [],
    true
  )
);

create policy applications_creator_select on public.applications
for select
using (applications.created_by = auth.uid());