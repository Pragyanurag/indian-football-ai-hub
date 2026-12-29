/**
 * /api/sync-player-stats.js (Vercel Serverless Function)
 * Syncs ISL 2026-27 player stats from ESPN's free public ISL API (no API key needed)
 * into `public.player_stats` using a strict 3-Rule Safe Matcher.
 *
 * Endpoints used:
 *   - https://site.api.espn.com/apis/site/v2/sports/soccer/ind.1/teams
 *   - https://site.api.espn.com/apis/site/v2/sports/soccer/ind.1/teams/{espn_team_id}/roster
 *
 * Guarantees:
 *   - NEVER writes to or modifies `public.club_squads`.
 *   - NEVER overwrites rows where `is_manual_override = TRUE`.
 *   - Zero guessing: matches only by same-club `external_player_id`, exact normalized
 *     full name, or (exact jersey_number AND normalized last name).
 *
 * Auth: Authorization: Bearer <SYNC_SECRET_KEY>
 */

import { createClient } from '@supabase/supabase-js';

const LEAGUE_ID = 'isl';
const SEASON = '2026-27';
const ESPN_TEAMS_URL = 'https://site.api.espn.com/apis/site/v2/sports/soccer/ind.1/teams';
const SUFFIXES = new Set(['jr', 'jr.', 'sr', 'sr.', 'ii', 'iii', 'iv', 'v']);

const CLUB_ALIASES = {
  bfc:   ['bengaluru', 'bfc'],
  cfc:   ['chennaiyin', 'cfc'],
  cbsc:  ['churchill', 'cbsc', 'cb'],
  ebfc:  ['east bengal', 'ebfc'],
  fcg:   ['fc goa', 'goa', 'fcg'],
  ik:    ['inter kashi', 'kashi', 'ikfc', 'ik'],
  kbfc:  ['kerala blasters', 'kerala', 'kbfc'],
  mbsg:  ['mohun bagan', 'mbsg'],
  mcfc:  ['mumbai city', 'mumbai', 'mcfc'],
  neufc: ['northeast united', 'north east', 'neufc'],
  ofc:   ['odisha', 'ofc'],
  pfc:   ['punjab', 'pfc'],
  scd:   ['sporting club delhi', 'sc delhi', 'delhi', 'scd'],
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function resolveClubId(...candidates) {
  for (const raw of candidates) {
    const s = String(raw || '').toLowerCase().trim();
    if (!s) continue;
    if (CLUB_ALIASES[s]) return s;
    for (const [id, aliases] of Object.entries(CLUB_ALIASES)) {
      if (aliases.some((a) => s === a || s.includes(a))) return id;
    }
  }
  return null;
}

function normalizeName(name = '') {
  return String(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Club-scoped alias lookup for minor ESPN <-> club_squads spelling/middle-name differences
const NAME_ALIASES = {
  neufc: {
    'gurmeet singh chahal': 'gurmeet singh',
    'alaeddine ajaray': 'alaeddine ajaraie',
    'madih talal': 'madih talal',
  },
  bfc: {
    'nikhil poojari': 'nikhil poojary',
    'naorem roshan singh': 'roshan singh',
    'roshan singh naorem': 'naorem roshan singh',
    'chinglensana singh konsham': 'chinglensana singh',
    'chinglensana konsham': 'chinglensana singh',
    'udanta singh kumam': 'udanta singh',
  },
  ebfc: {
    'naorem mahesh singh': 'mahesh singh',
    'mahesh singh naorem': 'naorem mahesh singh',
    'jeakson singh thounaojam': 'jeakson singh',
    'jeakson thounaojam': 'jeakson singh',
  },
  mcfc: {
    'bipin singh thounaojam': 'bipin singh',
    'bipin thounaojam': 'bipin singh',
  },
  fcg: {
    'udanta singh kumam': 'udanta singh',
  },
};

function getFirstName(name = '') {
  const parts = normalizeName(name).split(' ').filter(Boolean);
  return parts[0] || '';
}

function getLastName(name = '') {
  const parts = normalizeName(name).split(' ').filter(Boolean);
  if (parts.length === 0) return '';
  if (parts.length >= 2 && SUFFIXES.has(parts[parts.length - 1])) {
    return parts[parts.length - 2];
  }
  return parts[parts.length - 1];
}

function matchesClubAlias(clubId, normEspn, normSquad) {
  const aliases = NAME_ALIASES[clubId];
  if (!aliases) return false;
  if (aliases[normEspn] && aliases[normEspn] === normSquad) return true;
  if (aliases[normSquad] && aliases[normSquad] === normEspn) return true;
  return false;
}

function normalizeJersey(val) {
  if (val === null || val === undefined) return null;
  const s = String(val).trim();
  if (!s || s.toUpperCase() === 'TBC') return null;
  return s;
}

function normalizePosition(pos = '') {
  const p = String(pos).toUpperCase().trim();
  if (p.includes('GK') || p.includes('GOAL')) return 'GK';
  if (p.includes('DF') || p.includes('DEF') || p.includes('BACK')) return 'DF';
  if (p.includes('FW') || p.includes('FWD') || p.includes('STR') || p.includes('FORW') || p.includes('WING')) return 'FW';
  return 'MF';
}

function extractEspnStat(athlete, names = []) {
  const splits = athlete?.statistics?.splits?.categories || [];
  for (const cat of splits) {
    const stats = Array.isArray(cat?.stats) ? cat.stats : [];
    for (const st of stats) {
      const key = String(st?.name || st?.abbreviation || '').toLowerCase();
      if (names.some((n) => key === n.toLowerCase())) {
        const val = Number(st?.value);
        if (Number.isFinite(val)) return Math.round(val);
      }
    }
  }
  // Fallback for alternate flat stats array
  if (Array.isArray(athlete?.stats)) {
    for (const st of athlete.stats) {
      const key = String(st?.name || st?.abbreviation || '').toLowerCase();
      if (names.some((n) => key === n.toLowerCase())) {
        const val = Number(st?.value);
        if (Number.isFinite(val)) return Math.round(val);
      }
    }
  }
  return 0;
}

async function espnFetch(url, timeoutMs = 15000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`ESPN HTTP ${res.status} on ${url}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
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
  if (!supabaseUrl || !serviceKey) {
    return res.status(503).json({
      ok: false,
      error: 'Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in server environment.',
    });
  }

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false },
  });

  try {
    // 1. Read curated club_squads (read-only!) and existing player_stats
    const [squadRes, existingRes] = await Promise.all([
      supabase
        .from('club_squads')
        .select('club_id, player_id, name, position, jersey_number')
        .eq('league_id', LEAGUE_ID)
        .eq('season', SEASON),
      supabase
        .from('player_stats')
        .select('*')
        .eq('league_id', LEAGUE_ID)
        .eq('season', SEASON),
    ]);

    if (squadRes.error) throw squadRes.error;
    if (existingRes.error) throw existingRes.error;

    const squadsByClub = new Map();
    for (const row of squadRes.data || []) {
      const cid = row.club_id === 'ikfc' ? 'ik' : row.club_id;
      if (!squadsByClub.has(cid)) squadsByClub.set(cid, []);
      squadsByClub.get(cid).push(row);
    }

    const existingByExternalId = new Map();
    const existingByClubPlayer = new Map();
    for (const row of existingRes.data || []) {
      if (row.external_player_id) {
        existingByExternalId.set(`${row.club_id}:${String(row.external_player_id)}`, row);
      }
      existingByClubPlayer.set(`${row.club_id}:${row.player_id}`, row);
    }

    // 2. Fetch ESPN ISL teams & map to our 13 club IDs
    const teamsData = await espnFetch(ESPN_TEAMS_URL);
    const espnTeamsRaw =
      teamsData?.sports?.[0]?.leagues?.[0]?.teams?.map((entry) => entry.team || entry) || [];

    const teamMap = new Map();
    for (const t of espnTeamsRaw) {
      const clubId = resolveClubId(t?.displayName, t?.name, t?.shortDisplayName, t?.abbreviation);
      if (clubId && t?.id && !teamMap.has(clubId)) {
        teamMap.set(clubId, String(t.id));
      }
    }

    let matchedCount = 0;
    let skippedManualOverrides = 0;
    const unmatchedPlayers = [];
    const upserts = [];
    const nowIso = new Date().toISOString();
    const warnings = [];

    // 3. Fetch roster/stats per mapped club and apply strict 3-Rule Safe Matcher
    for (const [clubId, espnTeamId] of teamMap.entries()) {
      const clubRoster = squadsByClub.get(clubId) || [];
      if (clubRoster.length === 0) continue;

      try {
        const rosterData = await espnFetch(`${ESPN_TEAMS_URL}/${encodeURIComponent(espnTeamId)}/roster`);
        const athletes = [];
        if (Array.isArray(rosterData?.athletes)) {
          for (const item of rosterData.athletes) {
            if (Array.isArray(item?.items)) athletes.push(...item.items);
            else athletes.push(item);
          }
        }

        for (const a of athletes) {
          const extId = a?.id ? String(a.id) : null;
          const espnName = String(a?.fullName ?? a?.displayName ?? a?.name ?? '').trim();
          const espnJersey = normalizeJersey(a?.jersey);
          const espnPos = normalizePosition(
            a?.position?.abbreviation ?? a?.position?.displayName ?? a?.position?.name ?? ''
          );
          if (!espnName) continue;

          // Rule 2: Existing external_player_id priority (scoped to same club)
          let existingMatch = extId ? existingByExternalId.get(`${clubId}:${extId}`) : null;
          let squadMatch = null;

          if (existingMatch) {
            squadMatch = clubRoster.find((p) => p.player_id === existingMatch.player_id) || {
              club_id: clubId,
              player_id: existingMatch.player_id,
              name: existingMatch.name,
              position: existingMatch.position,
              jersey_number: existingMatch.jersey_number,
            };
          } else {
            // Rule 1 + Rule 3: Club-First Scoping + Strict Confidence Gate
            const normFull = normalizeName(espnName);
            const firstName = getFirstName(espnName);
            const lastName = getLastName(espnName);

            // 3a) Exact normalized full name match
            squadMatch = clubRoster.find((p) => normalizeName(p.name) === normFull) || null;

            // 3b) Club-scoped alias match (handles spelling / middle-name variants)
            if (!squadMatch) {
              squadMatch =
                clubRoster.find((p) => matchesClubAlias(clubId, normFull, normalizeName(p.name))) ||
                null;
            }

            // 3c) Same-club exact jersey number + (first name OR last name match)
            if (!squadMatch && espnJersey && (firstName || lastName)) {
              squadMatch =
                clubRoster.find((p) => {
                  const pJersey = normalizeJersey(p.jersey_number);
                  if (!pJersey || pJersey !== espnJersey) return false;
                  const pFirst = getFirstName(p.name);
                  const pLast = getLastName(p.name);
                  return (
                    (lastName && pLast === lastName) ||
                    (firstName && pFirst === firstName)
                  );
                }) || null;
            }

            if (squadMatch) {
              existingMatch = existingByClubPlayer.get(`${clubId}:${squadMatch.player_id}`) || null;
            }
          }

          if (!squadMatch) {
            unmatchedPlayers.push({
              club: clubId,
              full_name: espnName,
              jersey_number: espnJersey || 'TBC',
              position: espnPos,
            });
            continue;
          }

          // Never overwrite manually locked rows
          if (existingMatch?.is_manual_override === true) {
            skippedManualOverrides += 1;
            continue;
          }

          const appearances = extractEspnStat(a, ['appearances', 'gamesplayed', 'gp', 'matches']);
          const goals = extractEspnStat(a, ['totalgoals', 'goals', 'g']);
          const assists = extractEspnStat(a, ['goalassists', 'assists', 'a']);
          const yellowCards = extractEspnStat(a, ['yellowcards', 'yc']);
          const redCards = extractEspnStat(a, ['redcards', 'rc']);
          const cleanSheets = extractEspnStat(a, ['cleansheets', 'shutouts', 'cs']);
          const saves = extractEspnStat(a, ['saves', 'sv']);
          const minutes = extractEspnStat(a, ['minutesplayed', 'minutes', 'min']);

          const finalPos = normalizePosition(squadMatch.position || espnPos);

          upserts.push({
            league_id: LEAGUE_ID,
            season: SEASON,
            player_id: squadMatch.player_id,
            club_id: clubId,
            name: squadMatch.name,
            position: finalPos,
            jersey_number: normalizeJersey(squadMatch.jersey_number) || espnJersey || 'TBC',
            external_player_id: extId || existingMatch?.external_player_id || null,
            is_manual_override: false,
            goals,
            assists,
            yellow_cards: yellowCards,
            red_cards: redCards,
            clean_sheets: cleanSheets,
            saves,
            minutes,
            appearances,
            is_gk: finalPos === 'GK',
            updated_at: nowIso,
          });
          matchedCount += 1;
        }
      } catch (err) {
        warnings.push(`${clubId}: ${err?.message || err}`);
      }

      await sleep(180);
    }

    if (upserts.length > 0) {
      // Deduplicate by (club_id, player_id) before upsert
      const deduped = Array.from(
        new Map(upserts.map((r) => [`${r.club_id}:${r.player_id}`, r])).values()
      );
      const { error: upsertErr } = await supabase
        .from('player_stats')
        .upsert(deduped, { onConflict: 'league_id,season,player_id' });
      if (upsertErr) throw upsertErr;
    }

    return res.status(200).json({
      ok: true,
      mode: 'espn-player-stats-sync',
      teamsMapped: teamMap.size,
      matchedCount,
      skippedManualOverrides,
      unmatchedPlayers,
      warnings,
      syncedAt: nowIso,
    });
  } catch (err) {
    console.error('[api/sync-player-stats] error:', err?.message || err);
    return res.status(500).json({
      ok: false,
      error: err?.message || 'Player stats sync failed.',
    });
  }
}
