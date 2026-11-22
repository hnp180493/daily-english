-- =====================================================
-- Migration 19: data shared between daily-english and Nghe Nối Âm (same Google account, same project)
-- Needs migration 18 (public.nna_sync). No daily-english table changes; both functions run as the
-- signed-in user (SECURITY INVOKER), so row level security applies to every statement.
--
-- 1) nna_add_listening(...)  daily-english → Nghe Nối Âm, one direction:
--    minutes listened in daily-english's listening player go into Nghe Nối Âm's "Nhật ký nghe"
--    (its `listening-log` row in nna_sync). One entry per track per day (id 'de-…'); a later session of
--    the same track on the same day adds its seconds to that entry. Skipped when the learner has never
--    synced Nghe Nối Âm (no nna_sync rows), or deleted that entry in Nghe Nối Âm (tombstone).
--    Nghe Nối Âm sees a new rev on the row and merges it with its own copy (mergeListeningLog: union by id,
--    newer updatedAt wins).
--
-- 2) shared_learning_days(p_since, p_tz)  read only, for both apps:
--    the days the learner studied in either app, with which app. Each app computes the combined streak
--    from it. Nghe Nối Âm: stats.activeDays (local days). daily-english: the running streak range
--    (lastStreakDate, currentStreak) plus the days of the latest translation attempt per exercise and of
--    pronunciation attempts in user_progress (timestamps taken in p_tz).
--
-- Safe to run more than once.
-- =====================================================

CREATE OR REPLACE FUNCTION public.nna_add_listening(
  p_id TEXT,
  p_day DATE,
  p_seconds INTEGER,
  p_title TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  uid UUID := auth.uid();
  now_ms BIGINT := floor(extract(epoch FROM clock_timestamp()) * 1000);
  raw TEXT;
  doc JSONB;
  entries JSONB;
  idx INTEGER := -1;
  cur JSONB;
  secs INTEGER;
  mins INTEGER;
  i INTEGER;
  title TEXT := left(nullif(btrim(regexp_replace(coalesce(p_title, ''), '\s+', ' ', 'g')), ''), 120);
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'not signed in' USING ERRCODE = '28000';
  END IF;
  IF p_id IS NULL OR p_id !~ '^de-[a-z0-9-]{1,70}$' THEN
    RAISE EXCEPTION 'bad id' USING ERRCODE = '22023';
  END IF;
  IF p_day IS NULL OR p_day < current_date - 2 OR p_day > current_date + 2 THEN
    RAISE EXCEPTION 'bad day' USING ERRCODE = '22023';
  END IF;
  IF p_seconds IS NULL OR p_seconds < 1 OR p_seconds > 4 * 3600 THEN
    RAISE EXCEPTION 'bad seconds' USING ERRCODE = '22023';
  END IF;

  -- only for learners who use Nghe Nối Âm (never creates its data for a daily-english-only account)
  IF NOT EXISTS (SELECT 1 FROM nna_sync WHERE user_id = uid) THEN
    RETURN jsonb_build_object('ok', true, 'skipped', 'no-nna');
  END IF;

  SELECT value INTO raw FROM nna_sync WHERE user_id = uid AND key = 'listening-log' FOR UPDATE;
  BEGIN
    doc := CASE WHEN raw IS NULL THEN NULL ELSE raw::jsonb END;
  EXCEPTION WHEN others THEN
    RETURN jsonb_build_object('ok', true, 'skipped', 'unreadable');
  END;
  IF doc IS NULL OR jsonb_typeof(doc) <> 'object' THEN
    doc := jsonb_build_object('version', 1, 'entries', '[]'::jsonb);
  END IF;
  entries := CASE WHEN jsonb_typeof(doc->'entries') = 'array' THEN doc->'entries' ELSE '[]'::jsonb END;

  FOR i IN 0 .. jsonb_array_length(entries) - 1 LOOP
    IF entries->i->>'id' = p_id THEN
      idx := i;
    END IF;
  END LOOP;

  IF idx >= 0 THEN
    cur := entries->idx;
    IF cur->>'deleted' = 'true' THEN
      RETURN jsonb_build_object('ok', true, 'skipped', 'deleted');
    END IF;
    secs := least(600 * 60, coalesce(
      CASE WHEN jsonb_typeof(cur->'seconds') = 'number' THEN (cur->>'seconds')::numeric::integer END,
      CASE WHEN jsonb_typeof(cur->'minutes') = 'number' THEN (cur->>'minutes')::numeric::integer * 60 END,
      0) + p_seconds);
    mins := greatest(1, least(600, round(secs / 60.0)::integer));
    cur := cur || jsonb_build_object('seconds', secs, 'minutes', mins, 'updatedAt', now_ms);
    entries := jsonb_set(entries, ARRAY[idx::text], cur);
  ELSE
    secs := p_seconds;
    mins := greatest(1, least(600, round(secs / 60.0)::integer));
    cur := jsonb_build_object(
      'id', p_id,
      'startedAt', now_ms - p_seconds::bigint * 1000,
      'day', to_char(p_day, 'YYYY-MM-DD'),
      'minutes', mins,
      'seconds', secs,
      'source', 'khac',
      'updatedAt', now_ms
    );
    IF title IS NOT NULL THEN
      cur := cur || jsonb_build_object('title', title);
    END IF;
    entries := entries || jsonb_build_array(cur);
  END IF;

  doc := jsonb_set(doc, '{entries}', entries) || jsonb_build_object('version', 1);
  IF raw IS NULL THEN
    INSERT INTO nna_sync (user_id, key, value, device) VALUES (uid, 'listening-log', doc::text, 'Daily English');
  ELSE
    UPDATE nna_sync SET value = doc::text, device = 'Daily English' WHERE user_id = uid AND key = 'listening-log';
  END IF;
  RETURN jsonb_build_object('ok', true, 'id', p_id, 'minutes', mins);
END;
$$;

REVOKE ALL ON FUNCTION public.nna_add_listening(TEXT, DATE, INTEGER, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.nna_add_listening(TEXT, DATE, INTEGER, TEXT) TO authenticated;

-- =====================================================

CREATE OR REPLACE FUNCTION public.shared_learning_days(
  p_since DATE DEFAULT NULL,
  p_tz TEXT DEFAULT 'Asia/Ho_Chi_Minh'
)
RETURNS TABLE (day DATE, nna BOOLEAN, de BOOLEAN)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  uid UUID := auth.uid();
  since DATE := coalesce(p_since, current_date - 400);
  tz TEXT := 'Asia/Ho_Chi_Minh';
  stats JSONB;
  prog JSONB;
  streak INTEGER;
  last_day DATE;
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'not signed in' USING ERRCODE = '28000';
  END IF;
  IF p_tz IS NOT NULL AND EXISTS (SELECT 1 FROM pg_timezone_names WHERE name = p_tz) THEN
    tz := p_tz;
  END IF;

  -- Nghe Nối Âm: stats.activeDays (a broken value counts as none)
  BEGIN
    SELECT value::jsonb INTO stats FROM nna_sync WHERE user_id = uid AND key = 'stats';
  EXCEPTION WHEN others THEN
    stats := NULL;
  END;

  -- daily-english: user_progress.data (compressed format, docs/DATA_COMPRESSION_FORMAT.md)
  SELECT data INTO prog FROM user_progress WHERE user_id = uid;
  IF jsonb_typeof(prog->'currentStreak') = 'number' THEN
    streak := least(3650, (prog->>'currentStreak')::numeric::integer);
  END IF;
  IF prog->>'lastStreakDate' ~ '^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])' THEN
    BEGIN
      last_day := left(prog->>'lastStreakDate', 10)::date;
    EXCEPTION WHEN others THEN
      last_day := NULL;
    END;
  END IF;

  RETURN QUERY
    WITH raw AS (
      SELECT left(x, 10) AS d, 'nna'::text AS app
        FROM jsonb_array_elements_text(CASE WHEN jsonb_typeof(stats->'activeDays') = 'array' THEN stats->'activeDays' ELSE '[]'::jsonb END) AS x
        WHERE x ~ '^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'
      UNION ALL
      SELECT to_char(g, 'YYYY-MM-DD'), 'de'
        FROM generate_series(
          CASE WHEN streak > 0 AND last_day IS NOT NULL THEN last_day - (streak - 1) END,
          CASE WHEN streak > 0 AND last_day IS NOT NULL THEN last_day END,
          interval '1 day') AS g
      UNION ALL
      SELECT to_char((e.value->'tr'->>'t')::timestamptz AT TIME ZONE tz, 'YYYY-MM-DD'), 'de'
        FROM jsonb_each(CASE WHEN jsonb_typeof(prog->'exerciseHistory') = 'object' THEN prog->'exerciseHistory' ELSE '{}'::jsonb END) AS e
        WHERE jsonb_typeof(e.value) = 'object' AND e.value->'tr'->>'t' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}'
      UNION ALL
      SELECT to_char((a->>'t')::timestamptz AT TIME ZONE tz, 'YYYY-MM-DD'), 'de'
        FROM jsonb_array_elements(CASE WHEN jsonb_typeof(prog->'pa') = 'array' THEN prog->'pa' ELSE '[]'::jsonb END) AS a
        WHERE a->>'t' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}'
    )
    SELECT r.d::date, bool_or(r.app = 'nna'), bool_or(r.app = 'de')
      FROM raw r
      WHERE r.d::date BETWEEN since AND current_date + 1
      GROUP BY r.d
      ORDER BY r.d;
END;
$$;

REVOKE ALL ON FUNCTION public.shared_learning_days(DATE, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.shared_learning_days(DATE, TEXT) TO authenticated;
