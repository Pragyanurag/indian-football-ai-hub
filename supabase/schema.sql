-- Indian Football AI Hub — Supabase Postgres Schema
-- Tables: standings, fixtures, player_stats, match_votes
-- View: match_vote_totals (security_invoker = true)

create table if not exists public.standings (
  id bigint generated always as identity primary key,
  league_id text not null default 'isl',
  season text not null default '2026-27',
  club_id text not null,
  club_name text not null,
  short_code text not null,
  primary_color text not null default '#38bdf8',
  secondary_color text not null default '#0f172a',
  played int not null default 0,
  won int not null default 0,
  drawn int not null default 0,
  lost int not null default 0,
  gf int not null default 0,
  ga int not null default 0,
  total_games int not null default 24,
  form text[] not null default '{}',
  updated_at timestamptz not null default now(),
  unique (league_id, season, club_id)
);

create index if not exists idx_standings_league_season on public.standings (league_id, season);

create table if not exists public.fixtures (
  id text primary key,
  league_id text not null default 'isl',
  season text not null default '2026-27',
  matchday int not null default 1,
  kickoff_iso timestamptz not null,
  home_club_id text not null,
  away_club_id text not null,
  venue text not null,
  status text not null default 'upcoming' check (status in ('upcoming', 'live', 'completed')),
  home_score int,
  away_score int,
  updated_at timestamptz not null default now()
);

create index if not exists idx_fixtures_league_kickoff on public.fixtures (league_id, season, kickoff_iso);

create table if not exists public.player_stats (
  id bigint generated always as identity primary key,
  league_id text not null default 'isl',
  season text not null default '2026-27',
  player_id text not null,
  club_id text not null,
  name text not null,
  position text not null,
  jersey_number text not null default 'TBC',
  goals int not null default 0,
  assists int not null default 0,
  yellow_cards int not null default 0,
  red_cards int not null default 0,
  clean_sheets int not null default 0,
  saves int not null default 0,
  minutes int not null default 0,
  appearances int not null default 0,
  is_gk boolean not null default false,
  external_player_id text,
  is_manual_override boolean not null default false,
  updated_at timestamptz not null default now(),
  unique (league_id, season, player_id)
);

create index if not exists idx_player_stats_league_season on public.player_stats (league_id, season);
create index if not exists idx_player_stats_external_id on public.player_stats (external_player_id) where external_player_id is not null;

create table if not exists public.news_items (
  id text primary key,
  league_id text not null default 'isl',
  title text not null,
  source text not null default 'ISL News',
  published_at timestamptz not null default now(),
  url text not null,
  updated_at timestamptz not null default now()
);

create index if not exists idx_news_items_league_pub on public.news_items (league_id, published_at desc);

create table if not exists public.match_votes (
  id bigint generated always as identity primary key,
  fixture_id text not null references public.fixtures(id) on delete cascade,
  device_id text not null check (char_length(device_id) between 8 and 128),
  choice text not null check (choice in ('home', 'draw', 'away')),
  pred_home_score int check (pred_home_score is null or (pred_home_score >= 0 and pred_home_score <= 20)),
  pred_away_score int check (pred_away_score is null or (pred_away_score >= 0 and pred_away_score <= 20)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (fixture_id, device_id)
);

create index if not exists idx_match_votes_fixture on public.match_votes (fixture_id);

create table if not exists public.club_squads (
  id bigint generated always as identity primary key,
  league_id text not null default 'isl',
  season text not null default '2026-27',
  club_id text not null,
  player_id text not null,
  name text not null,
  position text not null default 'MF',
  jersey_number text not null default 'TBC',
  role text,
  nationality text,
  age int,
  dob text,
  updated_at timestamptz not null default now(),
  unique (league_id, season, club_id, player_id)
);

create index if not exists idx_club_squads_lookup on public.club_squads (league_id, season, club_id);

create table if not exists public.sync_metadata (
  key text primary key,
  last_synced_at timestamptz not null default now(),
  summary jsonb not null default '{}'::jsonb
);

create or replace view public.match_vote_totals
with (security_invoker = true)
as
select
  fixture_id,
  count(*) filter (where choice = 'home')::int as home_votes,
  count(*) filter (where choice = 'draw')::int as draw_votes,
  count(*) filter (where choice = 'away')::int as away_votes,
  count(*)::int as total_votes
from public.match_votes
group by fixture_id;

alter table public.standings enable row level security;
alter table public.fixtures enable row level security;
alter table public.player_stats enable row level security;
alter table public.match_votes enable row level security;
alter table public.club_squads enable row level security;
alter table public.sync_metadata enable row level security;
alter table public.news_items enable row level security;

create policy "Public read standings" on public.standings for select to anon, authenticated using (true);
create policy "Public read fixtures" on public.fixtures for select to anon, authenticated using (true);
create policy "Public read player_stats" on public.player_stats for select to anon, authenticated using (true);
create policy "Public read match_votes" on public.match_votes for select to anon, authenticated using (true);
create policy "Public read club_squads" on public.club_squads for select to anon, authenticated using (true);
create policy "Public read sync_metadata" on public.sync_metadata for select to anon, authenticated using (true);
create policy "Public read news_items" on public.news_items for select to anon, authenticated using (true);
create policy "Public insert match_votes" on public.match_votes for insert to anon, authenticated
  with check (char_length(device_id) between 8 and 128 and choice in ('home', 'draw', 'away'));

grant usage on schema public to anon, authenticated;
grant select on public.standings, public.fixtures, public.player_stats, public.match_votes, public.match_vote_totals, public.club_squads, public.sync_metadata, public.news_items to anon, authenticated;
grant insert on public.match_votes to anon, authenticated;
