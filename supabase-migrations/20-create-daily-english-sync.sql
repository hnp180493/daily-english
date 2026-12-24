-- =====================================================
-- Daily English (the new app in web/): account sync
-- Migration 20: one row per learner, everything the app keeps as one JSON text
--
-- * value = JSON text: chosen level, progress, the learner's own texts (web/src/core/merge.ts)
-- * rev   = goes up by one on every write, set by the database. A browser writes with "where rev = the one I read";
--           no row changed means another browser wrote in between: it reads again, merges and retries.
--
-- Only adds a table, a trigger function and its policies. No existing table changes. Safe to run more than once.
-- To undo: DROP TABLE public.daily_english_sync; DROP FUNCTION public.daily_english_sync_stamp();
-- =====================================================

CREATE TABLE IF NOT EXISTS public.daily_english_sync (
  user_id UUID PRIMARY KEY DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  value TEXT NOT NULL CHECK (octet_length(value) <= 3000000),
  rev BIGINT NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.daily_english_sync IS 'Daily English (web/): learner data as one JSON text per account';

CREATE OR REPLACE FUNCTION public.daily_english_sync_stamp()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := NOW();
  IF TG_OP = 'UPDATE' THEN
    NEW.user_id := OLD.user_id;
    NEW.rev := OLD.rev + 1;
  ELSE
    NEW.rev := 1;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.daily_english_sync_stamp() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS daily_english_sync_stamp ON public.daily_english_sync;
CREATE TRIGGER daily_english_sync_stamp
  BEFORE INSERT OR UPDATE ON public.daily_english_sync
  FOR EACH ROW EXECUTE FUNCTION public.daily_english_sync_stamp();

ALTER TABLE public.daily_english_sync ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "daily_english_sync select own" ON public.daily_english_sync;
DROP POLICY IF EXISTS "daily_english_sync insert own" ON public.daily_english_sync;
DROP POLICY IF EXISTS "daily_english_sync update own" ON public.daily_english_sync;

CREATE POLICY "daily_english_sync select own" ON public.daily_english_sync
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
CREATE POLICY "daily_english_sync insert own" ON public.daily_english_sync
  FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
CREATE POLICY "daily_english_sync update own" ON public.daily_english_sync
  FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);

REVOKE ALL ON public.daily_english_sync FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.daily_english_sync TO authenticated;
