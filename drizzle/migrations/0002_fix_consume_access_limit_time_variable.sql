CREATE OR REPLACE FUNCTION public.consume_access_limit(_key text, _max integer, _seconds integer)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
DECLARE
  current_attempts bigint;
  v_now timestamptz := now();
BEGIN
  IF _key IS NULL OR length(_key) = 0 OR _max IS NULL OR _max < 1 OR _seconds IS NULL OR _seconds < 1 THEN
    RETURN false;
  END IF;

  DELETE FROM public.access_attempt_counters
  WHERE expires_at <= v_now;

  INSERT INTO public.access_attempt_counters AS counters (key, window_started_at, attempts, expires_at)
  VALUES (_key, v_now, 1, v_now + make_interval(secs => _seconds))
  ON CONFLICT (key) DO UPDATE SET
    window_started_at = CASE
      WHEN counters.expires_at <= v_now THEN v_now
      ELSE counters.window_started_at
    END,
    attempts = CASE
      WHEN counters.expires_at <= v_now THEN 1
      ELSE counters.attempts + 1
    END,
    expires_at = CASE
      WHEN counters.expires_at <= v_now THEN v_now + make_interval(secs => _seconds)
      ELSE counters.expires_at
    END
  RETURNING attempts INTO current_attempts;

  RETURN current_attempts <= _max;
END;
$function$;

REVOKE ALL ON FUNCTION public.consume_access_limit(text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_access_limit(text, integer, integer) TO service_role;