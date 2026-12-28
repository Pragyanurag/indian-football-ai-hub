/**
 * /api/sync-football.js (Vercel Serverless Function)
 * Direct REST JSON sync for 2026-27 ISL Points Table via GOAL API (goal-api.com).
 * Zero LLM calls — never hits AI rate limits, 503s, or truncated JSON.
 *
 * Auth: Authorization: Bearer <SYNC_SECRET_KEY>
 * Server env vars required:
 *   - SUPABASE_URL
 *   - SUPABASE_SERVICE_ROLE_KEY
 *   - SYNC_SECRET_KEY
 *   - GOAL_API_KEY
 * Optional:
 *   - GOAL_API_BASE_URL      (default: https://api.goal-api.com/v1)
 *   - GOAL_API_ISL_LEAGUE_ID (auto-discovered via /leagues?search=Indian Super League if unset)
 */

import { createClient } from '@supabase/supabase-js';

const LEAGUE_ID = 'isl';
const SEASON = '2026-27';
const SYNC_KEY = 'isl-2026-27';
const DEFAULT_GOAL_BASE = 'https://api.goal-api.com/v1';

const CLUB_META = {
  bfc:   { name: 'Bengaluru FC',            short_code: 'BFC',   primary_color: '#1d4ed8', secondary_color: '#ef4444', aliases: ['bengaluru', 'bfc'] },
  cfc:   { name: 'Chennaiyin FC',           short_code: 'CFC',   primary_color: '#0284c7', secondary_color: '#fbbf24', aliases: ['chennaiyin', 'cfc'] },
  cbsc:  { name: 'Churchill Brothers SC',   short_code: 'CBSC',  primary_color: '#be123c', secondary_color: '#f8fafc', aliases: ['churchill', 'cbsc', 'cb'] },
  ebfc:  { name: 'East Bengal FC',          short_code: 'EBFC',  primary_color: '#dc2626', secondary_color: '#facc15', aliases: ['east bengal', 'ebfc'] },
  fcg:   { name: 'FC Goa',                  short_code: 'FCG',   primary_color: '#f97316', secondary_color: '#0f172a', aliases: ['fc goa', 'goa', 'fcg'] },
  ik:    { name: 'Inter Kashi',             short_code: 'IK',    primary_color: '#f59e0b', secondary_color: '#7f1d1d', aliases: ['inter kashi', 'kashi', 'ikfc', 'ik'] },
  kbfc:  { name: 'Kerala Blasters FC',      short_code: 'KBFC',  primary_color: '#eab308', secondary_color: '#1d4ed8', aliases: ['kerala blasters', 'kerala', 'kbfc'] },
  mbsg:  { name: 'Mohun Bagan Super Giant', short_code: 'MBSG',  primary_color: '#881337', secondary_color: '#15803d', aliases: ['mohun bagan', 'mbsg'] },
  mcfc:  { name: 'Mumbai City FC',          short_code: 'MCFC',  primary_color: '#0ea5e9', secondary_color: '#1e3a8a', aliases: ['mumbai city', 'mumbai', 'mcfc'] },
  neufc: { name: 'NorthEast United FC',     short_code: 'NEUFC', primary_color: '#e11d48', secondary_color: '#111827', aliases: ['northeast united', 'north east', 'neufc'] },
  ofc:   { name: 'Odisha FC',               short_code: 'OFC',   primary_color: '#4c1d95', secondary_color: '#f59e0b', aliases: ['odisha', 'ofc'] },
  pfc:   { name: 'Punjab FC',               short_code: 'PFC',   primary_color: '#ea580c', secondary_color: '#1e293b', aliases: ['punjab', 'pfc'] },
  scd:   { name: 'Sporting Club Delhi',     short_code: 'SCD',   primary_color: '#16a34a', secondary_color: '#0f172a', aliases: ['sporting club delhi', 'sc delhi', 'delhi', 'scd'] },
};

function resolveClubId(...candidates) {
  for (const raw of candidates) {
    const s = String(raw || '').toLowerCase().trim();
    if (!s) continue;
    if (CLUB_META[s]) return s;
    for (const [id, meta] of Object.entries(CLUB_META)) {
      if (meta.aliases.some((a) => s === a || s.includes(a))) {
        return id;
      }
    }
  }
  return null;
}

function normalizeForm(form) {
  if (Array.isArray(form)) {
    return form
      .map((x) => String(x || '').trim().toUpperCase()[0])
      .filter((x) => ['W', 'D', 'L'].includes(x))
      .slice(-5);
  }
  return String(form || '')
    .toUpperCase()
    .replace(/[^WDL]/g, '')
    .split('')
    .slice(-5);
}

async function goalApiFetch(url, apiKey, timeoutMs = 15000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.message || data?.error || `GOAL API HTTP ${res.status}`);
    }
    return data;
  } finally {
    clearTimeout(timer);
  }
}

async function resolveGoalIslLeagueId(baseUrl, apiKey) {
  const explicit = process.env.GOAL_API_ISL_LEAGUE_ID?.trim();
  if (explicit) return explicit;

  const res = await goalApiFetch(
    `${baseUrl}/leagues?search=${encodeURIComponent('Indian Super League')}`,
    apiKey
  );
  const list = Array.isArray(res?.data)
    ? res.data
    : Array.isArray(res?.data?.leagues)
    ? res.data.leagues
    : [];

  const match =
    list.find((l) => /indian super league/i.test(String(l?.name || ''))) ||
    list.find((l) => /india/i.test(String(l?.country || l?.countryName || ''))) ||
    list[0];

  if (!match?.id && !match?.slug) {
    throw new Error('Could not resolve Indian Super League ID from GOAL API. Set GOAL_API_ISL_LEAGUE_ID.');
  }
  return String(match.id || match.slug);
}

function extractGoalStandingsArray(payload) {
  if (Array.isArray(payload?.data?.standings)) return payload.data.standings;
  if (Array.isArray(payload?.data?.table)) return payload.data.table;
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.standings)) return payload.standings;
  return [];
}

export default async function handler(req, res) {
  if (req.method !== 'POST' && req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  const syncSecret = process.env.SYNC_SECRET_KEY?.trim();
  if (syncSecret) {
    const auth = req.headers?.authorization || '';
    if (auth !== `Bearer ${syncSecret}`) {
      return res.status(401).json({ error: 'Unauthorized sync trigger.' });
    }
  }

  const supabaseUrl = process.env.SUPABASE_URL?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const goalApiKey = process.env.GOAL_API_KEY?.trim();
  const goalBaseUrl = (process.env.GOAL_API_BASE_URL?.trim() || DEFAULT_GOAL_BASE).replace(/\/+$/, '');

  if (!supabaseUrl || !serviceKey) {
    return res.status(503).json({
      ok: false,
      error: 'Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in server environment.',
    });
  }

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false },
  });

  const nowIso = new Date().toISOString();
  const summary = {
    source: 'goal-api',
    standingsUpdated: 0,
    gdCorrections: 0,
    goalLeagueId: null,
  };

  try {
    let rawStandings = null;

    // Optional manual POST override for backfills/testing
    if (req.method === 'POST' && req.body) {
      const parsed = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body;
      if (Array.isArray(parsed?.standings) && parsed.standings.length > 0) {
        rawStandings = parsed.standings;
        summary.source = 'manual-override';
      }
    }

    if (!rawStandings) {
      if (!goalApiKey) {
        return res.status(503).json({
          ok: false,
          error: 'GOAL_API_KEY is not configured in server environment variables.',
        });
      }

      const goalLeagueId = await resolveGoalIslLeagueId(goalBaseUrl, goalApiKey);
      summary.goalLeagueId = goalLeagueId;

      const standingsPayload = await goalApiFetch(
        `${goalBaseUrl}/leagues/${encodeURIComponent(goalLeagueId)}/standings`,
        goalApiKey
      );
      rawStandings = extractGoalStandingsArray(standingsPayload);
    }

    const byClubId = new Map();
    for (const row of rawStandings) {
      const clubId = resolveClubId(
        row?.team?.name,
        row?.teamName,
        row?.team?.shortName,
        row?.club,
        row?.club_id,
        row?.club_name,
        row?.name
      );
      if (!clubId) continue;

      const meta = CLUB_META[clubId];
      const w = Math.max(0, Number(row.won ?? row.wins ?? row.all?.win ?? row.w) || 0);
      const d = Math.max(0, Number(row.drawn ?? row.draws ?? row.all?.draw ?? row.d) || 0);
      const l = Math.max(0, Number(row.lost ?? row.losses ?? row.all?.lose ?? row.l) || 0);
      const gf = Math.max(
        0,
        Number(row.goalsFor ?? row.goals_for ?? row.scored ?? row.all?.goals?.for ?? row.gf) || 0
      );
      const ga = Math.max(
        0,
        Number(row.goalsAgainst ?? row.goals_against ?? row.conceded ?? row.all?.goals?.against ?? row.ga) || 0
      );

      // Always compute gd = gf - ga deterministically in code
      const computedGd = Number(gf) - Number(ga);
      const reportedGd = row.goalDifference ?? row.gd;
      if (reportedGd !== undefined && Number(reportedGd) !== computedGd) {
        summary.gdCorrections += 1;
      }

      const gpRaw =
        row.played ?? row.matchesPlayed ?? row.gamesPlayed ?? row.all?.played ?? row.gp;
      const gp = w + d + l > 0 ? w + d + l : Math.max(0, Number(gpRaw) || 0);

      byClubId.set(clubId, {
        league_id: LEAGUE_ID,
        season: SEASON,
        club_id: clubId,
        club_name: meta.name,
        short_code: meta.short_code,
        primary_color: meta.primary_color,
        secondary_color: meta.secondary_color,
        played: gp,
        won: w,
        drawn: d,
        lost: l,
        gf,
        ga,
        total_games: 24,
        form: normalizeForm(row.form ?? ''),
        updated_at: nowIso,
      });
    }

    const rows = Array.from(byClubId.values());

    // Sanity check: never overwrite good Supabase data with incomplete/zeroed responses
    const allZeroGoals = rows.every((r) => r.gf === 0 && r.ga === 0);
    if (rows.length < 13 || allZeroGoals) {
      console.warn(
        `[api/sync-football] rejected update: clubs=${rows.length}/13, allZeroGoals=${allZeroGoals}, rawCount=${rawStandings.length}`
      );
      return res.status(422).json({
        ok: false,
        error:
          rows.length < 13
            ? `Rejected incomplete standings update: expected 13 clubs, got ${rows.length}. Existing data preserved.`
            : 'Rejected invalid standings update: all gf/ga values were 0. Existing data preserved.',
        clubsReceived: rows.length,
        rawCount: rawStandings.length,
        allZeroGoals,
        goalLeagueId: summary.goalLeagueId,
        ...(allZeroGoals ? { sampleRow: rawStandings[0] || null } : {}),
      });
    }

    const { error } = await supabase
      .from('standings')
      .upsert(rows, { onConflict: 'league_id,season,club_id' });
    if (error) throw error;
    summary.standingsUpdated = rows.length;

    await supabase.from('sync_metadata').upsert(
      {
        key: SYNC_KEY,
        last_synced_at: nowIso,
        summary,
      },
      { onConflict: 'key' }
    );

    return res.status(200).json({
      ok: true,
      mode: 'goal-api-standings-sync',
      last_synced_at: nowIso,
      ...summary,
    });
  } catch (err) {
    console.error('[api/sync-football] error:', err?.message || err);
    return res.status(500).json({
      ok: false,
      error: err?.message || 'GOAL API standings sync failed.',
    });
  }
}
