-- CivicPulse AI: columns that store the public department note and the resolution time.
-- Safe to re-run. Run this in Supabase -> SQL Editor if the authority console says
-- "the note could not be saved". It does NOT change any security settings.

alter table public.grievances add column if not exists resolution_note text;
alter table public.grievances add column if not exists resolved_at timestamptz;

-- Ask the API layer to pick up the new columns immediately (otherwise it can keep an old schema
-- cache and still report the columns as missing).
notify pgrst, 'reload schema';
