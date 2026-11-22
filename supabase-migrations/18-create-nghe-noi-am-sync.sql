-- =====================================================
-- Nghe Nối Âm (hnp180493.github.io/english-listening) cloud sync
-- Migration 18: one row per (user, storage key), written only through nna_sync_write()
--
-- Nghe Nối Âm is a separate app that signs in with the same Google account on this
-- Supabase project. It keeps its learning data in localStorage and syncs it here.
-- Docs: nghe-noi-am-source/docs/supabase-sync.md
--
-- * key   = the app's short storage key ('review-cards', 'listening-log', 'settings'…)
-- * value = the raw JSON text stored in localStorage under that key (text, not jsonb, so the
--           client can compare it byte for byte with what it last synced)
-- * rev   = a number from one global sequence, new on every insert and update. A client remembers
--           the rev it last saw per key; a different rev means "changed by someone else", even after
--           a delete and re-insert (no ABA).
--
-- Writes go through nna_sync_write(changes): every change names the rev it was built on, and the
-- whole batch is applied only if none of those rows changed in between (compare-and-swap,
-- all or nothing). On a conflict the client reads again, merges and retries. Nothing is
-- overwritten blindly.
--
-- Safe to run more than once.
-- =====================================================

CREATE SEQUENCE IF NOT EXISTS public.nna_sync_rev_seq;

CREATE TABLE IF NOT EXISTS public.nna_sync (
  user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  key TEXT NOT NULL CHECK (key ~ '^[a-z0-9][a-z0-9-]{0,63}$'),
  value TEXT NOT NULL CHECK (octet_length(value) <= 5000000),
  rev BIGINT NOT NULL DEFAULT nextval('public.nna_sync_rev_seq'),
  device TEXT CHECK (device IS NULL OR char_length(device) <= 80),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, key)
);

COMMENT ON TABLE public.nna_sync IS 'Nghe Nối Âm: learner data per storage key (raw JSON text), synced from the browser app; write via nna_sync_write()';

-- rev and updated_at are always set by the database, never by the client.
CREATE OR REPLACE FUNCTION public.nna_sync_stamp()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.rev := nextval('public.nna_sync_rev_seq');
  NEW.updated_at := NOW();
  IF TG_OP = 'UPDATE' THEN
    NEW.user_id := OLD.user_id;
    NEW.key := OLD.key;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS nna_sync_stamp ON public.nna_sync;
CREATE TRIGGER nna_sync_stamp
  BEFORE INSERT OR UPDATE ON public.nna_sync
  FOR EACH ROW EXECUTE FUNCTION public.nna_sync_stamp();

-- =====================================================
-- Row Level Security: only the owner sees and changes their rows
-- =====================================================

ALTER TABLE public.nna_sync ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "nna_sync select own" ON public.nna_sync;
DROP POLICY IF EXISTS "nna_sync insert own" ON public.nna_sync;
DROP POLICY IF EXISTS "nna_sync update own" ON public.nna_sync;
DROP POLICY IF EXISTS "nna_sync delete own" ON public.nna_sync;

CREATE POLICY "nna_sync select own" ON public.nna_sync
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "nna_sync insert own" ON public.nna_sync
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "nna_sync update own" ON public.nna_sync
  FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "nna_sync delete own" ON public.nna_sync
  FOR DELETE TO authenticated USING (auth.uid() = user_id);

REVOKE ALL ON public.nna_sync FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.nna_sync TO authenticated;
REVOKE ALL ON SEQUENCE public.nna_sync_rev_seq FROM anon;
GRANT USAGE, SELECT ON SEQUENCE public.nna_sync_rev_seq TO authenticated;

-- =====================================================
-- nna_sync_write(changes, device)
--   changes: [{ "key": "review-cards", "value": "<json text>" | null, "base": 123 | null }, …]
--     value null  = delete the row
--     base null   = the client expects no row yet
--     base number = the client expects the row at exactly this rev
--   returns { "ok": true, "revs": { "<key>": <new rev>, … } }
--        or { "ok": false, "error": "conflict", "key": "<key>" }   (nothing written)
--        or { "ok": false, "error": "quota" }                       (nothing written)
-- SECURITY INVOKER: runs as the signed-in user, so RLS applies to every statement.
-- =====================================================

CREATE OR REPLACE FUNCTION public.nna_sync_write(changes JSONB, device TEXT DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  uid UUID := auth.uid();
  c JSONB;
  k TEXT;
  v TEXT;
  base BIGINT;
  new_rev BIGINT;
  revs JSONB := '{}'::jsonb;
  total BIGINT;
  dev TEXT := left(device, 80);
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'not signed in' USING ERRCODE = '28000';
  END IF;
  IF changes IS NULL OR jsonb_typeof(changes) <> 'array' OR jsonb_array_length(changes) > 200 THEN
    RAISE EXCEPTION 'changes must be an array of at most 200 items' USING ERRCODE = '22023';
  END IF;

  BEGIN
    FOR c IN SELECT * FROM jsonb_array_elements(changes) LOOP
      k := c->>'key';
      base := CASE WHEN jsonb_typeof(c->'base') = 'number' THEN (c->>'base')::BIGINT ELSE NULL END;
      v := CASE WHEN jsonb_typeof(c->'value') = 'string' THEN c->>'value' ELSE NULL END;
      IF k IS NULL THEN
        RAISE EXCEPTION 'missing key' USING ERRCODE = '22023';
      END IF;

      IF v IS NOT NULL AND base IS NULL THEN
        INSERT INTO public.nna_sync (user_id, key, value, device) VALUES (uid, k, v, dev)
          ON CONFLICT (user_id, key) DO NOTHING
          RETURNING rev INTO new_rev;
        IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE = 'NNA01', MESSAGE = k; END IF;
        revs := revs || jsonb_build_object(k, new_rev);
      ELSIF v IS NOT NULL THEN
        UPDATE public.nna_sync SET value = v, device = dev
          WHERE user_id = uid AND nna_sync.key = k AND rev = base
          RETURNING rev INTO new_rev;
        IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE = 'NNA01', MESSAGE = k; END IF;
        revs := revs || jsonb_build_object(k, new_rev);
      ELSIF base IS NOT NULL THEN
        DELETE FROM public.nna_sync WHERE user_id = uid AND nna_sync.key = k AND rev = base;
        IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE = 'NNA01', MESSAGE = k; END IF;
      ELSE
        -- delete of a row the client never saw: fine only if there is none
        IF EXISTS (SELECT 1 FROM public.nna_sync WHERE user_id = uid AND nna_sync.key = k) THEN
          RAISE EXCEPTION USING ERRCODE = 'NNA01', MESSAGE = k;
        END IF;
      END IF;
    END LOOP;

    -- One learner's data stays small (the project's free 500 MB is shared with daily-english).
    SELECT COALESCE(SUM(octet_length(value)), 0) INTO total FROM public.nna_sync WHERE user_id = uid;
    IF total > 25000000 THEN
      RAISE EXCEPTION USING ERRCODE = 'NNA02', MESSAGE = 'quota';
    END IF;
  EXCEPTION
    WHEN SQLSTATE 'NNA01' THEN
      RETURN jsonb_build_object('ok', false, 'error', 'conflict', 'key', SQLERRM);
    WHEN SQLSTATE 'NNA02' THEN
      RETURN jsonb_build_object('ok', false, 'error', 'quota');
  END;

  RETURN jsonb_build_object('ok', true, 'revs', revs);
END;
$$;

REVOKE ALL ON FUNCTION public.nna_sync_write(JSONB, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.nna_sync_write(JSONB, TEXT) TO authenticated;
