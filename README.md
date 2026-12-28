# Indian Football AI Hub (ISL 2026–27)

A public, no-login, mobile-first Indian Football web app starting with **ISL 2026–27**, with a league selector ready for **Durand Cup** and **Indian Football League**.

## Features

1. **Chat Analyzer** — Quick-tap chips + deterministic local JS math engine (`W*3+D`, `GF-GA`, `GR` out of 24, `Max`, Top 2 / 4 / 6 gaps) before calling `/api/chat`.
2. **Points Table (Broadcast Style)** — Club-color left accent strips, glowing `Pts` pills, `+GD` / `-GD` badges, `W/D/L` form badges, zone tints (`1–2` Semi-Finals, `3–6` Playoffs, `13` Relegation). Loads crests strictly from `/public/logos/{clubId}.svg` with automatic initials fallback.
3. **Fixtures** — Matchday cards with IST kickoff times, venue, score pills, and club filter dropdown.
4. **Lineups & Player Stats** — Leaderboards (Top Scorers, Top Assists, Yellow/Red Cards, Clean Sheets) + Interactive single-club **Build Your Own XI** sandbox (6 valid 11-player formations, tap-to-swap & desktop drag-and-drop, **Screenshot View** with footer credit). Unverified jersey numbers are strictly marked `TBC`.
5. **Predictions** — No-login anonymous community voting synced with Supabase (`match_votes` + `match_vote_totals` view) with live split percentage bar and optional exact scoreline.

## Environment Variables

Copy `.env.example` to `.env.local` for local dev, and configure in **Vercel / Netlify Project Settings → Environment Variables**:

### Server-side only (never exposed to browser)
- `ROUTER_API_URL` — Full URL to your `universal-ai-search-router` `POST /api/chat` endpoint
- `ROUTER_SECRET_KEY` — Shared Bearer secret matching the router's `ROUTER_API_SECRET`
- `SUPABASE_URL` — Used by `/api/sync-football`
- `SUPABASE_SERVICE_ROLE_KEY` — Used only by `/api/sync-football`
- `SYNC_SECRET_KEY` — Bearer token for GitHub Actions / Supabase Cron calls

### Frontend public (protected by Supabase RLS)
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`

## 24/7 Cloud Sync

- Schema is live in Supabase (`standings`, `fixtures`, `player_stats`, `match_votes`, `match_vote_totals`) and backed up in [supabase/schema.sql](./supabase/schema.sql).
- `.github/workflows/sync-football.yml` calls `POST /api/sync-football` nightly at **23:15 IST**. Add `SYNC_ENDPOINT_URL` and `SYNC_SECRET_KEY` as GitHub repository secrets.

## Adding Official Club Crests

Drop official SVGs in `public/logos/` matching the `{clubId}.svg` names listed in `public/logos/README.md`.
