-- CivicPulse AI: fresh-install schema.
-- Run once in Supabase -> SQL Editor on a NEW project. For an existing project use
-- supabase/migrations/001_harden_existing.sql instead.
--
-- Security model: the public (anon key) can only READ. Every write (new report, support, status
-- change) goes through the Next.js API routes, which use the service-role key.

create table if not exists public.grievances (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  title text not null,
  category text not null,
  responsible_department text not null,
  priority_level text not null check (priority_level in ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
  urgency_score integer not null default 0 check (urgency_score between 0 and 100),
  statutory_sla_hours integer not null default 48 check (statutory_sla_hours > 0),
  ai_summary text,
  citizen_note text,
  citizen_language text,
  regional_citizen_explainer text,
  formal_legal_notice text,
  image_url text,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  address_display text,
  upvotes integer not null default 1,
  status text not null default 'OPEN' check (status in ('OPEN', 'IN_PROGRESS', 'RESOLVED')),
  resolution_note text,
  resolved_at timestamptz,
  live_weather_context jsonb not null default '{}'::jsonb,
  agent_execution_trace jsonb not null default '[]'::jsonb
);

create index if not exists grievances_status_idx on public.grievances (status);
create index if not exists grievances_geo_idx on public.grievances (latitude, longitude);
create index if not exists grievances_created_idx on public.grievances (created_at desc);

-- One supporter, one vote. voter_hash is a salted hash of an anonymous device id; no personal data.
create table if not exists public.grievance_votes (
  grievance_id uuid not null references public.grievances (id) on delete cascade,
  voter_hash text not null,
  created_at timestamptz not null default now(),
  primary key (grievance_id, voter_hash)
);

create or replace function public.increment_upvotes(gid uuid)
returns integer
language sql
security definer
set search_path = public
as $$
  update public.grievances set upvotes = upvotes + 1 where id = gid returning upvotes;
$$;
revoke all on function public.increment_upvotes(uuid) from public, anon, authenticated;

alter table public.grievances enable row level security;
alter table public.grievance_votes enable row level security;

drop policy if exists "Public read" on public.grievances;
create policy "Public read" on public.grievances for select using (true);
-- No insert/update/delete policies: the service-role key bypasses RLS, the anon key cannot write.

do $$ begin
  alter publication supabase_realtime add table public.grievances;
exception when others then null;
end $$;

-- Evidence photos: anyone can view, only the server can upload.
insert into storage.buckets (id, name, public)
values ('civic-evidence', 'civic-evidence', true)
on conflict (id) do update set public = true;

drop policy if exists "Public Read Civic Evidence" on storage.objects;
create policy "Public Read Civic Evidence" on storage.objects for select using (bucket_id = 'civic-evidence');
