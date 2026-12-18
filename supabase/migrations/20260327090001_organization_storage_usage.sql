create or replace function public.organization_storage_used_bytes(p_organization_id uuid)
returns bigint
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_bytes bigint;
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;

  if not exists (
    select 1
    from public.organization_profiles op
    where op.organization_id = p_organization_id
      and op.profile_id = auth.uid()
      and op.role in ('admin', 'advisor')
      and op.status = 'active'
  ) then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  select
    coalesce((
      select sum(coalesce((f.metadata->>'size')::bigint, 0))
      from public.files f
      join public.applications a on a.id = f.application_id
      where a.organization_id = p_organization_id
    ), 0)
    +
    coalesce((
      select sum(coalesce((org_f.metadata->>'size')::bigint, 0))
      from public.organization_files org_f
      where org_f.organization_id = p_organization_id
    ), 0)
  into v_bytes;

  return coalesce(v_bytes, 0);
end;
$$;

revoke all on function public.organization_storage_used_bytes(uuid) from public;
grant execute on function public.organization_storage_used_bytes(uuid) to authenticated;
