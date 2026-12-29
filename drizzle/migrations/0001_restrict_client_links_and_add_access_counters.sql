REVOKE ALL ON FUNCTION public.client_link_token(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.client_link_token(text) TO service_role;

REVOKE ALL ON TABLE public.client_links, public.organizer_access FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.client_links, public.organizer_access TO service_role;
ALTER TABLE public.client_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organizer_access ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.access_attempt_counters (
  key text PRIMARY KEY,
  window_started_at timestamp with time zone NOT NULL,
  attempts bigint NOT NULL,
  expires_at timestamp with time zone NOT NULL
);

CREATE INDEX access_attempt_counters_expires_at_idx
  ON public.access_attempt_counters (expires_at);

REVOKE ALL ON TABLE public.access_attempt_counters FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.access_attempt_counters TO service_role;
ALTER TABLE public.access_attempt_counters ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.consume_access_limit(_key text, _max integer, _seconds integer)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
DECLARE
  current_attempts bigint;
  current_time timestamp with time zone := now();
BEGIN
  IF _key IS NULL OR length(_key) = 0 OR _max IS NULL OR _max < 1 OR _seconds IS NULL OR _seconds < 1 THEN
    RETURN false;
  END IF;

  DELETE FROM public.access_attempt_counters
  WHERE expires_at <= current_time;

  INSERT INTO public.access_attempt_counters AS counters (key, window_started_at, attempts, expires_at)
  VALUES (_key, current_time, 1, current_time + make_interval(secs => _seconds))
  ON CONFLICT (key) DO UPDATE SET
    window_started_at = CASE
      WHEN counters.expires_at <= current_time THEN current_time
      ELSE counters.window_started_at
    END,
    attempts = CASE
      WHEN counters.expires_at <= current_time THEN 1
      ELSE counters.attempts + 1
    END,
    expires_at = CASE
      WHEN counters.expires_at <= current_time THEN current_time + make_interval(secs => _seconds)
      ELSE counters.expires_at
    END
  RETURNING attempts INTO current_attempts;

  RETURN current_attempts <= _max;
END;
$function$;

REVOKE ALL ON FUNCTION public.consume_access_limit(text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_access_limit(text, integer, integer) TO service_role;