# Sharing data with Nghe Nối Âm

Nghe Nối Âm (https://hnp180493.github.io/english-listening/, repo `hnp180493/english-listening`) is a listening app
that signs in with the same Google account on this Supabase project (main project). Its own data lives in
`public.nna_sync` (migration 18). The full design is in that repo: `docs/supabase-sync.md`.

What daily-english does with it (migration 19, `src/app/services/nna-bridge.service.ts`):

- **Listening minutes → Nghe Nối Âm's "Nhật ký nghe".** The listening player counts the time the speech engine
  actually speaks (`ListenClock`, at most 2 min per utterance). When the learner leaves a track (or closes the tab)
  after at least 30 s, it calls `nna_add_listening`: one log entry per track per day (`de-<track>-<yyyymmdd>`, later
  visits add their seconds). Accounts that never used Nghe Nối Âm are skipped by the function, so it never creates
  Nghe Nối Âm data for them.
- **A streak counting both apps (read only).** The Today page calls `shared_learning_days` and, when the learner has
  Nghe Nối Âm days, shows "Tính cả Nghe Nối Âm: chuỗi N ngày học" under the streak.

Everything is best effort: signed out, offline, or the migration missing → nothing is sent or shown, nothing breaks.
No daily-english table or stored format was changed.
