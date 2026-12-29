/**
 * /api/sync-football.js (Vercel Serverless Function)
 * Direct REST JSON sync for 2026-27 ISL data via GOAL API (goal-api.com).
 * Zero LLM calls — never hits AI rate limits, 503s, or truncated JSON.
 *
 * Query params:
 *   - ?type=standings (default) — Syncs 13-club Points Table to `standings`
 *   - ?type=fixtures            — Syncs paginated fixtures to `fixtures`
 *   - ?type=squads              — Syncs club rosters to `club_squads` (manual trigger; optional &club=neufc)
 *
 * Auth: Authorization: Bearer <SYNC_SECRET_KEY>
 * Server env vars required:
 *   - SUPABASE_URL
 *   - SUPABASE_SERVICE_ROLE_KEY
 *   - SYNC_SECRET_KEY
 *   - GOAL_API_KEY
 * Optional:
 *   - GOAL_API_BASE_URL      (default: https://api.goal-api.com/v1)
 *   - GOAL_API_ISL_LEAGUE_ID (default: cmr77dvry008arx06q35z3h2m)
 */

import { createClient } from '@supabase/supabase-js';

const LEAGUE_ID = 'isl';
const SEASON = '2026-27';
const SYNC_KEY = 'isl-2026-27';
const DEFAULT_GOAL_BASE = 'https://api.goal-api.com/v1';
const DEFAULT_ISL_LEAGUE_ID = 'cmr77dvry008arx06q35z3h2m';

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

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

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

function slugify(str = '') {
  return String(str)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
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

function normalizePosition(pos = '') {
  const p = String(pos).toUpperCase().trim();
  if (p.includes('GK') || p.includes('GOAL')) return 'GK';
  if (p.includes('DF') || p.includes('DEF') || p.includes('CB') || p.includes('LB') || p.includes('RB') || p.includes('WB') || p.includes('BACK')) return 'DF';
  if (p.includes('FW') || p.includes('FWD') || p.includes('ST') || p.includes('STR') || p.includes('WING') || p.includes('LW') || p.includes('RW') || p.includes('CF') || p.includes('ATT') || p.includes('FORW')) return 'FW';
  return 'MF';
}

function normalizeFixtureStatus(raw = '') {
  const s = String(raw || '').toLowerCase().trim();
  if (/(ft|finished|completed|final|ended|full)/.test(s)) return 'completed';
  if (/(live|in_play|inplay|1h|2h|ht|playing)/.test(s)) return 'live';
  return 'upcoming';
}

function parseMatchday(raw) {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  const m = String(raw || '').match(/(\d+)/);
  return m ? Number(m[1]) : 1;
}

function getQueryParam(req, name) {
  if (req.query && req.query[name] !== undefined) return String(req.query[name]);
  try {
    const url = new URL(req.url || '', 'http://localhost');
    return url.searchParams.get(name) || '';
  } catch {
    return '';
  }
}

function logSupabasePermHint(tableName, error) {
  const msg = String(error?.message || error || '');
  if (error?.code === '42501' || /permission denied|row-level security|not authorized/i.test(msg)) {
    console.error(
      `[api/sync-football] PERMISSION ERROR on public.${tableName}: ensure SUPABASE_SERVICE_ROLE_KEY is set and service_role has INSERT/UPDATE/SELECT grants on public.${tableName}.`
    );
  }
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

function extractArray(payload, keys = []) {
  for (const k of keys) {
    if (Array.isArray(payload?.data?.[k])) return payload.data[k];
    if (Array.isArray(payload?.[k])) return payload[k];
  }
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload)) return payload;
  return [];
}

async function syncStandings({ supabase, goalBaseUrl, goalLeagueId, goalApiKey, nowIso, manualStandings }) {
  let rawStandings = manualStandings || null;
  if (!rawStandings) {
    const payload = await goalApiFetch(
      `${goalBaseUrl}/leagues/${encodeURIComponent(goalLeagueId)}/standings`,
      goalApiKey
    );
    rawStandings = extractArray(payload, ['standings', 'table']);
  }

  const byClubId = new Map();
  let gdCorrections = 0;

  for (const row of rawStandings) {
    const clubId = resolveClubId(
      row?.teamName,
      row?.team?.name,
      row?.team?.shortName,
      row?.club,
      row?.club_id,
      row?.club_name,
      row?.name
    );
    if (!clubId) continue;

    const meta = CLUB_META[clubId];
    const w = Math.max(0, Number(row.overallLeagueW ?? row.won ?? row.wins ?? row.w ?? 0) || 0);
    const d = Math.max(0, Number(row.overallLeagueD ?? row.drawn ?? row.draws ?? row.d ?? 0) || 0);
    const l = Math.max(0, Number(row.overallLeagueL ?? row.lost ?? row.losses ?? row.l ?? 0) || 0);
    const gf = Math.max(0, Number(row.overallLeagueGF ?? row.goalsFor ?? row.goals_for ?? row.gf ?? 0) || 0);
    const ga = Math.max(0, Number(row.overallLeagueGA ?? row.goalsAgainst ?? row.goals_against ?? row.ga ?? 0) || 0);

    // Always compute gd = gf - ga deterministically in code
    const computedGd = gf - ga;
    const reportedGd = row.goalDifference ?? row.gd;
    if (reportedGd !== undefined && Number(reportedGd) !== computedGd) {
      gdCorrections += 1;
    }

    const gpVal = Number(row.overallLeaguePlayed ?? row.played ?? row.gp ?? 0) || 0;
    const gp = gpVal > 0 ? gpVal : w + d + l;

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
  const allZeroGoals = rows.every((r) => r.gf === 0 && r.ga === 0);
  if (rows.length < 13 || allZeroGoals) {
    return {
      status: 422,
      body: {
        ok: false,
        error:
          rows.length < 13
            ? `Rejected incomplete standings update: expected 13 clubs, got ${rows.length}. Existing data preserved.`
            : 'Rejected invalid standings update: all gf/ga values were 0. Existing data preserved.',
        clubsReceived: rows.length,
        rawCount: rawStandings.length,
        allZeroGoals,
        goalLeagueId,
      },
    };
  }

  const { error } = await supabase
    .from('standings')
    .upsert(rows, { onConflict: 'league_id,season,club_id' });
  if (error) {
    logSupabasePermHint('standings', error);
    throw error;
  }

  return {
    status: 200,
    summary: { standingsUpdated: rows.length, gdCorrections, goalLeagueId },
  };
}

const SEASON_START_ISO = '2026-08-01T00:00:00Z';
const SEASON_END_ISO = '2027-07-31T23:59:59Z';

function isCurrentSeasonFixture(fx, kickoffIso) {
  if (kickoffIso < SEASON_START_ISO || kickoffIso > SEASON_END_ISO) return false;
  const seasonLabel = String(fx?.season ?? fx?.seasonName ?? '').trim();
  if (seasonLabel && !/(2026|26[-/]27)/.test(seasonLabel)) return false;
  return true;
}

async function syncFixtures({ supabase, goalBaseUrl, goalLeagueId, goalApiKey, nowIso }) {
  const allFixtures = [];
  let offset = 0;
  const maxPages = 10;

  for (let page = 0; page < maxPages; page += 1) {
    const url =
      offset > 0
        ? `${goalBaseUrl}/leagues/${encodeURIComponent(goalLeagueId)}/fixtures?offset=${offset}`
        : `${goalBaseUrl}/leagues/${encodeURIComponent(goalLeagueId)}/fixtures`;

    const payload = await goalApiFetch(url, goalApiKey);
    const items = extractArray(payload, ['fixtures', 'matches']);
    allFixtures.push(...items);

    const pagination = payload?.pagination || payload?.data?.pagination || null;
    if (!pagination?.hasMore || items.length === 0) break;

    const nextOffset =
      typeof pagination.nextOffset === 'number'
        ? pagination.nextOffset
        : offset + items.length;
    if (nextOffset <= offset) break;
    offset = nextOffset;
  }

  const byId = new Map();
  let skippedOldSeason = 0;

  for (const fx of allFixtures) {
    const homeId = resolveClubId(
      fx?.homeTeam?.name,
      fx?.homeTeamName,
      fx?.home?.name,
      fx?.homeTeam?.shortName,
      fx?.home_club_id
    );
    const awayId = resolveClubId(
      fx?.awayTeam?.name,
      fx?.awayTeamName,
      fx?.away?.name,
      fx?.awayTeam?.shortName,
      fx?.away_club_id
    );
    if (!homeId || !awayId || homeId === awayId) continue;

    const rawKickoff = fx?.kickoffUtc ?? fx?.kickoff ?? fx?.startTime ?? fx?.date ?? fx?.kickoff_iso;
    const dt = rawKickoff ? new Date(rawKickoff) : null;
    if (!dt || Number.isNaN(dt.getTime())) continue;
    const kickoffIso = dt.toISOString();

    // Strictly keep only 2026-27 ISL season fixtures
    if (!isCurrentSeasonFixture(fx, kickoffIso)) {
      skippedOldSeason += 1;
      continue;
    }

    const dateKey = kickoffIso.slice(0, 10).replace(/-/g, '');
    const status = normalizeFixtureStatus(fx?.status ?? fx?.matchStatus);
    const homeScoreRaw = fx?.homeScore ?? fx?.score?.home ?? fx?.homeGoals ?? null;
    const awayScoreRaw = fx?.awayScore ?? fx?.score?.away ?? fx?.awayGoals ?? null;
    const hasScore = status === 'completed' || status === 'live';

    const venue = String(fx?.venue?.name ?? fx?.venueName ?? fx?.venue ?? fx?.stadium ?? 'TBC').trim() || 'TBC';
    const id = String(fx?.id || `isl-2627-${dateKey}-${homeId}-${awayId}`);

    byId.set(id, {
      id,
      league_id: LEAGUE_ID,
      season: SEASON,
      matchday: parseMatchday(fx?.matchday ?? fx?.round ?? fx?.week),
      kickoff_iso: kickoffIso,
      home_club_id: homeId,
      away_club_id: awayId,
      venue,
      status,
      home_score: hasScore && homeScoreRaw != null && homeScoreRaw !== '' ? Number(homeScoreRaw) : null,
      away_score: hasScore && awayScoreRaw != null && awayScoreRaw !== '' ? Number(awayScoreRaw) : null,
      updated_at: nowIso,
    });
  }

  const rows = Array.from(byId.values());
  if (rows.length === 0) {
    return {
      status: 422,
      body: {
        ok: false,
        error: 'No valid 2026-27 ISL fixtures mapped from GOAL API response. Existing data preserved.',
        rawCount: allFixtures.length,
        skippedOldSeason,
        goalLeagueId,
      },
    };
  }

  const { error } = await supabase
    .from('fixtures')
    .upsert(rows, { onConflict: 'id' });
  if (error) {
    logSupabasePermHint('fixtures', error);
    throw error;
  }

  return {
    status: 200,
    summary: {
      fixturesUpdated: rows.length,
      skippedOldSeason,
      rawCount: allFixtures.length,
      goalLeagueId,
    },
  };
}

function isActive2026Player(p) {
  if (!p || typeof p !== 'object') return false;
  if (p.active === false || p.isActive === false || p.inSquad === false) return false;

  const statusText = String(p.status ?? p.playerStatus ?? p.squadStatus ?? '').toLowerCase();
  if (/(inactive|departed|released|retired|loan(ed)?\s*out|transferred|\bleft\b)/.test(statusText)) {
    return false;
  }

  const seasonLabel = String(p.season ?? p.seasonName ?? '').trim();
  if (seasonLabel && !/(2026|26[-/]27)/.test(seasonLabel)) {
    return false;
  }

  const endRaw = p.endDate ?? p.leftDate ?? p.contractEnd ?? null;
  if (endRaw) {
    const endDt = new Date(endRaw);
    if (!Number.isNaN(endDt.getTime()) && endDt.toISOString() < '2026-06-01T00:00:00Z') {
      return false;
    }
  }

  const updatedRaw = p.updatedAt ?? p.lastUpdated ?? p.updated_at ?? null;
  if (updatedRaw) {
    const updDt = new Date(updatedRaw);
    if (!Number.isNaN(updDt.getTime()) && updDt.getUTCFullYear() < 2026) {
      return false;
    }
  }

  return true;
}

async function syncSquads({ supabase, goalBaseUrl, goalLeagueId, goalApiKey, clubFilter, nowIso }) {
  // Fetch team IDs from /leagues/{id}/teams (fallback to /standings)
  let rawTeams = [];
  try {
    const teamsPayload = await goalApiFetch(
      `${goalBaseUrl}/leagues/${encodeURIComponent(goalLeagueId)}/teams`,
      goalApiKey
    );
    rawTeams = extractArray(teamsPayload, ['teams']);
  } catch (err) {
    console.warn('[api/sync-football] /teams fallback to /standings:', err?.message || err);
  }

  if (rawTeams.length === 0) {
    const stPayload = await goalApiFetch(
      `${goalBaseUrl}/leagues/${encodeURIComponent(goalLeagueId)}/standings`,
      goalApiKey
    );
    rawTeams = extractArray(stPayload, ['standings', 'table']);
  }

  const targetsByClub = new Map();
  const seenTeamIds = new Set();
  for (const t of rawTeams) {
    const clubId = resolveClubId(t?.name, t?.teamName, t?.team?.name, t?.shortName);
    const teamId = t?.id ?? t?.teamId ?? t?.team?.id;
    if (!clubId || !teamId) continue;
    if (clubFilter && clubId !== clubFilter) continue;
    const tid = String(teamId);
    if (seenTeamIds.has(tid) || targetsByClub.has(clubId)) continue;
    seenTeamIds.add(tid);
    targetsByClub.set(clubId, { clubId, teamId: tid });
  }
  const targets = Array.from(targetsByClub.values());

  const warnings = [];
  let clubsProcessed = 0;
  let totalPlayersUpdated = 0;
  let filteredOutCount = 0;
  let samplePlayer = null;

  for (let i = 0; i < targets.length; i += 1) {
    const { clubId, teamId } = targets[i];
    try {
      const sqPayload = await goalApiFetch(
        `${goalBaseUrl}/teams/${encodeURIComponent(teamId)}/players`,
        goalApiKey
      );
      const rawPlayers = extractArray(sqPayload, ['squad', 'players', 'roster']);
      if (!samplePlayer && rawPlayers.length > 0) {
        samplePlayer = rawPlayers[0];
      }

      const clubMap = new Map();
      for (const p of rawPlayers) {
        if (!isActive2026Player(p)) {
          filteredOutCount += 1;
          continue;
        }

        const name = String(p?.name ?? p?.playerName ?? p?.fullName ?? p?.player?.name ?? '').trim();
        if (!name) continue;
        const rawNum =
          p?.shirtNumber ?? p?.jerseyNumber ?? p?.jersey ?? p?.number ?? p?.player?.shirtNumber ?? null;
        const playerId = String(p?.id ?? p?.playerId ?? p?.player?.id ?? `${clubId}-${slugify(name)}`);
        const rawAge = p?.age ?? p?.player?.age ?? null;
        const parsedAge =
          rawAge !== null && rawAge !== undefined && Number.isFinite(Number(rawAge)) ? Number(rawAge) : null;
        const dob = p?.dob ?? p?.dateOfBirth ?? p?.birthDate ?? p?.player?.dob ?? null;
        const nationality = p?.nationality ?? p?.country ?? p?.player?.nationality ?? null;
        const rawPos = p?.position ?? p?.role ?? p?.player?.position ?? '';

        clubMap.set(playerId, {
          league_id: LEAGUE_ID,
          season: SEASON,
          club_id: clubId,
          player_id: playerId,
          name,
          position: normalizePosition(rawPos),
          jersey_number:
            rawNum !== null && rawNum !== undefined && String(rawNum).trim() !== ''
              ? String(rawNum).trim()
              : 'TBC',
          role: rawPos ? String(rawPos).trim() : null,
          nationality: nationality ? String(nationality).trim() : null,
          age: parsedAge,
          dob: dob ? String(dob).trim() : null,
          updated_at: nowIso,
        });
      }

      const clubRows = Array.from(clubMap.values());
      // Replace this club's rows ONLY when we have a non-empty fresh roster
      if (clubRows.length > 0) {
        const { error: delErr } = await supabase
          .from('club_squads')
          .delete()
          .eq('league_id', LEAGUE_ID)
          .eq('season', SEASON)
          .eq('club_id', clubId);
        if (delErr) {
          logSupabasePermHint('club_squads', delErr);
          throw delErr;
        }

        const { error: insErr } = await supabase
          .from('club_squads')
          .upsert(clubRows, { onConflict: 'league_id,season,club_id,player_id' });
        if (insErr) {
          logSupabasePermHint('club_squads', insErr);
          throw insErr;
        }

        totalPlayersUpdated += clubRows.length;
        clubsProcessed += 1;
      } else {
        warnings.push(`${clubId}: 0 active 2026-27 players after filtering (existing rows preserved)`);
      }
    } catch (err) {
      warnings.push(`${clubId}: ${err?.message || err}`);
    }

    if (i < targets.length - 1) {
      await sleep(250);
    }
  }

  if (totalPlayersUpdated === 0) {
    return {
      status: 422,
      body: {
        ok: false,
        mode: 'goal-api-squads',
        error: 'No active 2026-27 squad players mapped from GOAL API. Existing data preserved.',
        clubsProcessed,
        playersUpdated: 0,
        filteredOutCount,
        teamsChecked: targets.length,
        samplePlayer,
        warnings,
      },
    };
  }

  return {
    status: 200,
    summary: {
      clubsProcessed,
      playersUpdated: totalPlayersUpdated,
      filteredOutCount,
      teamsSynced: targets.length,
      samplePlayer,
      warnings,
      goalLeagueId,
    },
  };
}

const ESPN_NEWS_URL = 'https://site.api.espn.com/apis/site/v2/sports/soccer/ind.1/news?limit=5';

async function syncNews({ supabase, nowIso }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  let data;
  try {
    const res = await fetch(ESPN_NEWS_URL, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`ESPN news HTTP ${res.status}`);
    data = await res.json();
  } finally {
    clearTimeout(timer);
  }

  const articles = Array.isArray(data?.articles) ? data.articles.slice(0, 5) : [];
  const rows = articles
    .map((a, idx) => {
      const url = a?.links?.web?.href || a?.links?.api?.self?.href || '';
      const title = String(a?.headline || '').trim();
      if (!title || !url || !url.startsWith('http')) return null;
      return {
        id: String(a?.dataSourceIdentifier || a?.id || `isl-news-${idx}-${slugify(title)}`),
        league_id: LEAGUE_ID,
        title,
        source: String(a?.source || a?.byline || 'ESPN India').slice(0, 40),
        published_at: a?.published ? new Date(a.published).toISOString() : nowIso,
        url,
        updated_at: nowIso,
      };
    })
    .filter(Boolean);

  if (rows.length > 0) {
    const { error } = await supabase
      .from('news_items')
      .upsert(rows, { onConflict: 'id' });
    if (error) {
      logSupabasePermHint('news_items', error);
      throw error;
    }
  }

  return {
    status: 200,
    summary: { newsUpdated: rows.length },
  };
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
  const goalLeagueId = process.env.GOAL_API_ISL_LEAGUE_ID?.trim() || DEFAULT_ISL_LEAGUE_ID;

  if (!supabaseUrl || !serviceKey) {
    return res.status(503).json({
      ok: false,
      error: 'Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in server environment.',
    });
  }

  const syncType = (getQueryParam(req, 'type') || 'standings').toLowerCase().trim();
  const clubFilter = resolveClubId(getQueryParam(req, 'club'));

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false },
  });

  const nowIso = new Date().toISOString();

  try {
    let manualStandings = null;
    if (req.method === 'POST' && req.body) {
      const parsed = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body;
      if (Array.isArray(parsed?.standings) && parsed.standings.length > 0) {
        manualStandings = parsed.standings;
      }
    }

    if (!manualStandings && !goalApiKey) {
      return res.status(503).json({
        ok: false,
        error: 'GOAL_API_KEY is not configured in server environment variables.',
      });
    }

    if (syncType === 'squads') {
      return res.status(200).json({
        ok: true,
        mode: 'locked-verified-squads',
        message: 'Squads are managed via verified Supabase seed in club_squads (2026-27).',
      });
    }

    let result;
    if (syncType === 'fixtures') {
      result = await syncFixtures({ supabase, goalBaseUrl, goalLeagueId, goalApiKey, nowIso });
    } else if (syncType === 'news') {
      result = await syncNews({ supabase, nowIso });
    } else {
      result = await syncStandings({ supabase, goalBaseUrl, goalLeagueId, goalApiKey, nowIso, manualStandings });
      // Best-effort lightweight news refresh alongside standings (never fails standings sync)
      if (result.status === 200) {
        try {
          const newsRes = await syncNews({ supabase, nowIso });
          result.summary.newsUpdated = newsRes.summary.newsUpdated;
        } catch (newsErr) {
          console.warn('[api/sync-football] news refresh skipped:', newsErr?.message || newsErr);
        }
      }
    }

    if (result.status !== 200) {
      return res.status(result.status).json(result.body);
    }

    await supabase.from('sync_metadata').upsert(
      {
        key: SYNC_KEY,
        last_synced_at: nowIso,
        summary: { type: syncType, ...result.summary },
      },
      { onConflict: 'key' }
    );

    return res.status(200).json({
      ok: true,
      mode: `goal-api-${syncType}`,
      last_synced_at: nowIso,
      ...result.summary,
    });
  } catch (err) {
    console.error(`[api/sync-football:${syncType}] error:`, err?.message || err);
    return res.status(500).json({
      ok: false,
      type: syncType,
      error: err?.message || `GOAL API ${syncType} sync failed.`,
    });
  }
}
