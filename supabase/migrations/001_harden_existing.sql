-- CivicPulse AI: upgrade an EXISTING database. Safe to re-run.
--
-- ORDER MATTERS. Before running this file:
--   1. Add SUPABASE_SERVICE_ROLE_KEY (Supabase -> Project Settings -> API) to your hosting environment.
--   2. Redeploy, so the API routes write with the service-role key.
-- After this migration the public (anon) key can only READ. If you run it first, report submission
-- will fail until the key is set.

-- 1. Accountability columns used by the authority console.
alter table public.grievances add column if not exists resolution_note text;
alter table public.grievances add column if not exists resolved_at timestamptz;

-- 2. Remove reporter emails that earlier versions wrote into the public citizen_note column.
update public.grievances
set citizen_note = btrim(regexp_replace(citizen_note, '\[Reported by:[^\]]*\]', '', 'g'))
where citizen_note like '%[Reported by:%';

-- 3. One supporter, one vote.
create table if not exists public.grievance_votes (
  grievance_id uuid not null references public.grievances (id) on delete cascade,
  voter_hash text not null,
  created_at timestamptz not null default now(),
  primary key (grievance_id, voter_hash)
);
alter table public.grievance_votes enable row level security;

create or replace function public.increment_upvotes(gid uuid)
returns integer
language sql
security definer
set search_path = public
as $$
  update public.grievances set upvotes = upvotes + 1 where id = gid returning upvotes;
$$;
revoke all on function public.increment_upvotes(uuid) from public, anon, authenticated;

-- 4. Read-only for the public. Writes now go through the API routes with the service-role key.
alter table public.grievances enable row level security;
drop policy if exists "Allow public read access" on public.grievances;
drop policy if exists "Public read" on public.grievances;
create policy "Public read" on public.grievances for select using (true);
drop policy if exists "Allow public insert access" on public.grievances;
drop policy if exists "Allow public update access" on public.grievances;

-- 5. Evidence bucket: public read, server-only upload.
drop policy if exists "Public Upload Civic Evidence" on storage.objects;
drop policy if exists "Public Read Civic Evidence" on storage.objects;
create policy "Public Read Civic Evidence" on storage.objects for select using (bucket_id = 'civic-evidence');

-- 6. Sensible value checks (skipped if existing rows would violate them).
do $$ begin
  alter table public.grievances add constraint grievances_status_check
    check (status in ('OPEN', 'IN_PROGRESS', 'RESOLVED')) not valid;
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.grievances add constraint grievances_geo_check
    check (latitude between -90 and 90 and longitude between -180 and 180) not valid;
exception when duplicate_object then null; end $$;

create index if not exists grievances_status_idx on public.grievances (status);
create index if not exists grievances_geo_idx on public.grievances (latitude, longitude);
