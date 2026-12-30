-- Keep the repository's clean-install schema aligned with the live BK-BusiCare-One quota reservation API.
-- The private.ai_content_usage table and service_role table grants are created by
-- 20261121000000_ai_content_usage_quota.sql.

create or replace function public.reserve_ai_content_generation_v2(target_actor uuid)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  minute_count integer;
  daily_count integer;
  reservation_id bigint;
begin
  if coalesce(auth.jwt()->>'role', '') <> 'service_role' then
    raise exception 'Service role required';
  end if;
  if target_actor is null then
    raise exception 'Authenticated user required';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(target_actor::text, 0));
  delete from private.ai_content_usage
  where created_at < now() - interval '24 hours';

  select count(*)::integer into minute_count
  from private.ai_content_usage
  where user_id = target_actor and created_at >= now() - interval '1 minute';

  select count(*)::integer into daily_count
  from private.ai_content_usage
  where user_id = target_actor and created_at >= now() - interval '24 hours';

  if minute_count >= 5 or daily_count >= 50 then
    return null;
  end if;

  insert into private.ai_content_usage(user_id)
  values (target_actor)
  returning id into reservation_id;

  return reservation_id;
end;
$$;

revoke all on function public.reserve_ai_content_generation_v2(uuid) from public, anon, authenticated;
grant execute on function public.reserve_ai_content_generation_v2(uuid) to service_role;

create or replace function public.release_ai_content_generation_reservation(
  target_actor uuid,
  target_reservation_id bigint
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  deleted_count integer;
begin
  if coalesce(auth.jwt()->>'role', '') <> 'service_role' then
    raise exception 'Service role required';
  end if;
  if target_actor is null or target_reservation_id is null then
    return false;
  end if;

  delete from private.ai_content_usage
  where id = target_reservation_id and user_id = target_actor;

  get diagnostics deleted_count = row_count;
  return deleted_count = 1;
end;
$$;

revoke all on function public.release_ai_content_generation_reservation(uuid, bigint) from public, anon, authenticated;
grant execute on function public.release_ai_content_generation_reservation(uuid, bigint) to service_role;
