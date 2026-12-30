-- Track AI usage as a reservation so failed provider calls can be refunded.
-- The existing private.ai_content_usage table is retained; no user records are deleted
-- except the same 24-hour expiry cleanup already used by the existing quota function.

CREATE OR REPLACE FUNCTION public.reserve_ai_content_generation_v2(target_actor uuid)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  minute_count integer;
  daily_count integer;
  reservation_id bigint;
BEGIN
  IF coalesce(auth.jwt()->>'role', '') <> 'service_role' THEN
    RAISE EXCEPTION 'Service role required';
  END IF;
  IF target_actor IS NULL THEN
    RAISE EXCEPTION 'Authenticated user required';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(target_actor::text, 0));
  DELETE FROM private.ai_content_usage
  WHERE created_at < now() - interval '24 hours';

  SELECT count(*)::integer INTO minute_count
  FROM private.ai_content_usage
  WHERE user_id = target_actor AND created_at >= now() - interval '1 minute';

  SELECT count(*)::integer INTO daily_count
  FROM private.ai_content_usage
  WHERE user_id = target_actor AND created_at >= now() - interval '24 hours';

  IF minute_count >= 5 OR daily_count >= 50 THEN
    RETURN NULL;
  END IF;

  INSERT INTO private.ai_content_usage(user_id)
  VALUES (target_actor)
  RETURNING id INTO reservation_id;

  RETURN reservation_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.release_ai_content_generation_reservation(
  target_actor uuid,
  target_reservation_id bigint
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  deleted_count integer;
BEGIN
  IF coalesce(auth.jwt()->>'role', '') <> 'service_role' THEN
    RAISE EXCEPTION 'Service role required';
  END IF;
  IF target_actor IS NULL OR target_reservation_id IS NULL THEN
    RETURN false;
  END IF;

  DELETE FROM private.ai_content_usage
  WHERE id = target_reservation_id AND user_id = target_actor;

  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count = 1;
END;
$function$;

REVOKE ALL ON FUNCTION public.reserve_ai_content_generation_v2(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.release_ai_content_generation_reservation(uuid, bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_ai_content_generation_v2(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.release_ai_content_generation_reservation(uuid, bigint) TO service_role;
