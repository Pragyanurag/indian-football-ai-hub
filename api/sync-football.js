/**
 * /api/sync-football.js (Vercel Serverless Function)
 * Automatically fetches live 2026-27 ISL standings, fixtures, and club squads
 * using the existing universal-ai-search-router (`needSearch: true`), validates
 * all math (`gd = gf - ga`), and upserts into Supabase.
 *
 * Query params:
 *   - ?type=core     (default) Syncs standings + fixtures (stays well under 8k TPM)
 *   - ?type=standings Syncs standings only
 *   - ?type=fixtures  Syncs fixtures only
 *   - ?type=squads    Syncs club squads only (optional &club=neufc for single club)
 *   - ?type=all       Syncs standings, fixtures, and concise squads sequentially
 *
 * Auth: Authorization: Bearer <SYNC_SECRET_KEY>
 * Server env vars required:
 *   - SUPABASE_URL
 *   - SUPABASE_SERVICE_ROLE_KEY
 *   - SYNC_SECRET_KEY
 *   - ROUTER_API_URL
 *   - ROUTER_SECRET_KEY
 */

import { createClient } from '@supabase/supabase-js';

const LEAGUE_ID = 'isl';
const SEASON = '2026-27';
const SYNC_KEY = 'isl-2026-27';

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

function resolveClubId(raw = '') {
  const s = String(raw).toLowerCase().trim();
  if (!s) return null;
  if (CLUB_META[s]) return s;
  for (const [id, meta] of Object.entries(CLUB_META)) {
    if (meta.aliases.some((a) => s === a || s.includes(a))) {
      return id;
    }
  }
  return null;
}

function slugify(str = '') {
  return String(str)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
}

/**
 * Safely strips markdown code fences and extracts the substring from the first
 * `{` or `[` to its matching closing `}` or `]` (respecting JSON strings & escapes),
 * ignoring any trailing prose so JSON.parse never fails on extra text.
 */
export function extractJson(rawText = '') {
  const text = String(rawText || '')
    .replace(/```(?:json)?\s*/gi, '')
    .replace(/```/g, '')
    .trim();

  const objStart = text.indexOf('{');
  const arrStart = text.indexOf('[');
  let start = -1;
  if (objStart !== -1 && arrStart !== -1) {
    start = Math.min(objStart, arrStart);
  } else {
    start = objStart !== -1 ? objStart : arrStart;
  }

  if (start === -1) {
    const snippet = text.slice(0, 240);
    console.error('[sync-football] extractJson: no JSON start token. Snippet:', snippet);
    throw new Error(`No JSON object/array found in router response. Snippet: ${snippet}`);
  }

  const openChar = text[start];
  const closeChar = openChar === '{' ? '}' : ']';

  let depth = 0;
  let inString = false;
  let escaped = false;
  let end = -1;

  for (let i = start; i < text.length; i += 1) {
    const ch = text[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === openChar) {
      depth += 1;
    } else if (ch === closeChar) {
      depth -= 1;
      if (depth === 0) {
        end = i;
        break;
      }
    }
  }

  const candidate =
    end !== -1
      ? text.slice(start, end + 1)
      : text.slice(start, Math.max(text.lastIndexOf('}'), text.lastIndexOf(']')) + 1);

  try {
    return JSON.parse(candidate);
  } catch (err) {
    const snippet = candidate.slice(0, 280);
    console.error('[sync-football] extractJson parse failed:', err.message, '| Snippet:', snippet);
    throw new Error(`JSON parse failed: ${err.message}. Snippet: ${snippet}`);
  }
}

function toKickoffIso(dateStr, timeIstStr) {
  const d = String(dateStr || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return null;
  const rawTime = String(timeIstStr || '19:30').trim().toUpperCase();
  const m = rawTime.match(/(\d{1,2}):(\d{2})\s*(AM|PM)?/);
  let hh = 19;
  let mm = 30;
  if (m) {
    hh = Number(m[1]);
    mm = Number(m[2]);
    if (m[3] === 'PM' && hh < 12) hh += 12;
    if (m[3] === 'AM' && hh === 12) hh = 0;
  }
  const pad = (n) => String(n).padStart(2, '0');
  return new Date(`${d}T${pad(hh)}:${pad(mm)}:00+05:30`).toISOString();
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
  if (p.includes('DF') || p.includes('DEF') || p.includes('CB') || p.includes('LB') || p.includes('RB') || p.includes('WB')) return 'DF';
  if (p.includes('FW') || p.includes('FWD') || p.includes('ST') || p.includes('STR') || p.includes('WING') || p.includes('LW') || p.includes('RW') || p.includes('CF')) return 'FW';
  return 'MF';
}

/**
 * Calls universal-ai-search-router with per-fetch timeout and 1 retry on 429/5xx/abort.
 * Uses compact maxResults/maxTokens to avoid Groq 8k TPM rate limits.
 */
async function queryRouterJson({
  routerUrl,
  routerSecret,
  prompt,
  searchQuery,
  systemPrompt,
  maxResults = 5,
  maxTokens = 1200,
  timeoutMs = 22000,
  retries = 1,
}) {
  const headers = { 'Content-Type': 'application/json' };
  if (routerSecret) headers.Authorization = `Bearer ${routerSecret}`;

  let lastErr = null;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(routerUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          task: 'indian-football-sync',
          prompt,
          searchQuery,
          systemPrompt,
          needSearch: true,
          forceRefresh: attempt === 0,
          maxResults,
          maxTokens,
          temperature: 0.1,
        }),
        signal: controller.signal,
      });

      const data = await res.json().catch(() => ({}));
      if (res.status === 429 || res.status >= 500) {
        const msg = data?.error || `Router HTTP ${res.status}`;
        lastErr = new Error(msg);
        if (attempt < retries) {
          console.warn(`[sync-football] retry ${attempt + 1} after ${msg}`);
          await sleep(1800 * (attempt + 1));
          continue;
        }
        throw lastErr;
      }

      if (!res.ok || !data?.content) {
        throw new Error(data?.error || `Router HTTP ${res.status}`);
      }

      return extractJson(data.content);
    } catch (err) {
      lastErr = err?.name === 'AbortError' ? new Error(`Router timed out after ${timeoutMs}ms`) : err;
      if (attempt < retries && (err?.name === 'AbortError' || /429|rate limit|timeout/i.test(lastErr.message))) {
        console.warn(`[sync-football] retry ${attempt + 1} after: ${lastErr.message}`);
        await sleep(1800 * (attempt + 1));
        continue;
      }
      throw lastErr;
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastErr || new Error('Router request failed.');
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
  const routerUrl = process.env.ROUTER_API_URL?.trim();
  const routerSecret = process.env.ROUTER_SECRET_KEY?.trim();

  if (!supabaseUrl || !serviceKey) {
    return res.status(503).json({
      ok: false,
      error: 'Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in server environment.',
    });
  }

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false },
  });

  // ?type=core (default: standings + fixtures), ?type=standings, ?type=fixtures, ?type=squads, ?type=all
  const syncType = (getQueryParam(req, 'type') || 'core').toLowerCase().trim();
  const clubParam = resolveClubId(getQueryParam(req, 'club'));

  const nowIso = new Date().toISOString();
  const summary = {
    syncType,
    standingsUpdated: 0,
    fixturesUpdated: 0,
    squadPlayersUpdated: 0,
    gdCorrections: 0,
    warnings: [],
  };

  try {
    let manualPayload = null;
    if (req.method === 'POST' && req.body) {
      const parsed = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body;
      if (parsed && (parsed.standings || parsed.fixtures || parsed.squads)) {
        manualPayload = parsed;
      }
    }

    let rawStandings = manualPayload?.standings || [];
    let rawFixtures = manualPayload?.fixtures || [];
    let rawSquads = manualPayload?.squads || [];

    if (!manualPayload) {
      if (!routerUrl) {
        return res.status(503).json({
          ok: false,
          error: 'ROUTER_API_URL is not configured for live sync.',
        });
      }

      const jsonOnlySystem =
        'Strict JSON extractor. Output ONLY minified valid JSON with no markdown, no prose, no notes. Unknown jersey numbers = "TBC".';

      const shouldFetchStandings = syncType === 'core' || syncType === 'standings' || syncType === 'all';
      const shouldFetchFixtures = syncType === 'core' || syncType === 'fixtures' || syncType === 'all';
      const shouldFetchSquads = syncType === 'squads' || syncType === 'all';

      // a) Compact live 2026-27 ISL standings for all 13 clubs
      if (shouldFetchStandings) {
        try {
          const standingsData = await queryRouterJson({
            routerUrl,
            routerSecret,
            maxResults: 5,
            maxTokens: 1100,
            searchQuery: 'ISL 2026-27 points table standings 13 clubs',
            systemPrompt: jsonOnlySystem,
            prompt:
              'Compact JSON only for 2026-27 ISL standings (all 13 clubs): {"standings":[{"club":"BFC","gp":0,"w":0,"d":0,"l":0,"gf":0,"ga":0,"pts":0,"form":"WWDLW"}]}',
          });
          rawStandings = Array.isArray(standingsData?.standings)
            ? standingsData.standings
            : Array.isArray(standingsData)
            ? standingsData
            : [];
        } catch (err) {
          summary.warnings.push(`standings_fetch: ${err.message}`);
        }
      }

      // Small pause to avoid Groq 429 burst between consecutive router calls
      if (shouldFetchStandings && shouldFetchFixtures) {
        await sleep(1200);
      }

      // b) Compact upcoming 2026-27 ISL fixtures
      if (shouldFetchFixtures) {
        try {
          const fixturesData = await queryRouterJson({
            routerUrl,
            routerSecret,
            maxResults: 4,
            maxTokens: 900,
            searchQuery: 'ISL 2026-27 upcoming fixtures schedule IST',
            systemPrompt: jsonOnlySystem,
            prompt:
              'Compact JSON only for next 8 upcoming ISL 2026-27 fixtures: {"fixtures":[{"date":"YYYY-MM-DD","time_ist":"19:30","home_team":"BFC","away_team":"NEUFC","venue":"City","status":"upcoming","matchday":11}]}',
          });
          rawFixtures = Array.isArray(fixturesData?.fixtures)
            ? fixturesData.fixtures
            : Array.isArray(fixturesData)
            ? fixturesData
            : [];
        } catch (err) {
          summary.warnings.push(`fixtures_fetch: ${err.message}`);
        }
      }

      if (shouldFetchSquads && (shouldFetchStandings || shouldFetchFixtures)) {
        await sleep(1500);
      }

      // c) Optional concise squads/key XI fetch (run via ?type=squads to stay under 8k TPM)
      if (shouldFetchSquads) {
        try {
          const targetClubLabel = clubParam
            ? `${CLUB_META[clubParam].name} (${CLUB_META[clubParam].short_code})`
            : 'NEUFC, BFC, MBSG, FCG, EBFC';
          const squadsData = await queryRouterJson({
            routerUrl,
            routerSecret,
            maxResults: 4,
            maxTokens: 1200,
            searchQuery: clubParam
              ? `${CLUB_META[clubParam].name} ISL 2026-27 squad players`
              : 'ISL 2026-27 key squad players starting XI clubs',
            systemPrompt: jsonOnlySystem,
            prompt:
              `Compact JSON only with key 11-14 players for ${targetClubLabel} (no prose, number="TBC" if unverified): {"squads":[{"club":"CODE","players":[{"name":"Full Name","position":"GK|DF|MF|FW","number":"TBC"}]}]}`,
          });
          rawSquads = Array.isArray(squadsData?.squads)
            ? squadsData.squads
            : Array.isArray(squadsData)
            ? squadsData
            : [];
        } catch (err) {
          summary.warnings.push(`squads_fetch: ${err.message}`);
        }
      }
    }

    // 1. Always compute gd = gf - ga in code before upserting standings
    if (rawStandings.length > 0) {
      const rows = [];
      for (const item of rawStandings) {
        const clubId = resolveClubId(item.club || item.club_id || item.club_name);
        if (!clubId) continue;
        const meta = CLUB_META[clubId];
        const w = Math.max(0, Number(item.w ?? item.won) || 0);
        const d = Math.max(0, Number(item.d ?? item.drawn) || 0);
        const l = Math.max(0, Number(item.l ?? item.lost) || 0);
        const gf = Math.max(0, Number(item.gf) || 0);
        const ga = Math.max(0, Number(item.ga) || 0);

        // Enforce exact deterministic goal difference
        const computedGd = gf - ga;
        if (item.gd !== undefined && Number(item.gd) !== computedGd) {
          summary.gdCorrections += 1;
        }
        item.gd = computedGd;

        const gp = w + d + l > 0 ? w + d + l : Math.max(0, Number(item.gp ?? item.played) || 0);
        rows.push({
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
          form: normalizeForm(item.form),
          updated_at: nowIso,
        });
      }

      if (rows.length > 0) {
        const { error } = await supabase
          .from('standings')
          .upsert(rows, { onConflict: 'league_id,season,club_id' });
        if (error) throw error;
        summary.standingsUpdated = rows.length;
      }
    }

    // 2. Validate and upsert fixtures
    if (rawFixtures.length > 0) {
      const rows = [];
      for (const fx of rawFixtures) {
        const homeId = resolveClubId(fx.home_team || fx.home_club_id);
        const awayId = resolveClubId(fx.away_team || fx.away_club_id);
        const kickoffIso = fx.kickoff_iso || toKickoffIso(fx.date, fx.time_ist);
        if (!homeId || !awayId || homeId === awayId || !kickoffIso) continue;
        const dateKey = kickoffIso.slice(0, 10).replace(/-/g, '');
        const status = fx.status === 'completed' || fx.status === 'live' ? fx.status : 'upcoming';
        rows.push({
          id: fx.id || `isl-2627-${dateKey}-${homeId}-${awayId}`,
          league_id: LEAGUE_ID,
          season: SEASON,
          matchday: Number(fx.matchday) || 1,
          kickoff_iso: kickoffIso,
          home_club_id: homeId,
          away_club_id: awayId,
          venue: String(fx.venue || 'TBC').trim(),
          status,
          home_score: status === 'completed' && fx.home_score != null ? Number(fx.home_score) : null,
          away_score: status === 'completed' && fx.away_score != null ? Number(fx.away_score) : null,
          updated_at: nowIso,
        });
      }

      if (rows.length > 0) {
        const { error } = await supabase
          .from('fixtures')
          .upsert(rows, { onConflict: 'id' });
        if (error) throw error;
        summary.fixturesUpdated = rows.length;
      }
    }

    // 3. Validate and upsert club squads
    if (rawSquads.length > 0) {
      const rows = [];
      for (const sq of rawSquads) {
        const clubId = resolveClubId(sq.club || sq.club_id);
        if (!clubId || !Array.isArray(sq.players)) continue;
        for (const p of sq.players) {
          const name = String(p?.name || '').trim();
          if (!name) continue;
          const jersey = p.number ?? p.jersey_number;
          rows.push({
            league_id: LEAGUE_ID,
            season: SEASON,
            club_id: clubId,
            player_id: `${clubId}-${slugify(name)}`,
            name,
            position: normalizePosition(p.position || p.role),
            jersey_number:
              jersey !== undefined && jersey !== null && String(jersey).trim() !== ''
                ? String(jersey).trim()
                : 'TBC',
            role: p.role ? String(p.role).trim() : null,
            updated_at: nowIso,
          });
        }
      }

      if (rows.length > 0) {
        const { error } = await supabase
          .from('club_squads')
          .upsert(rows, { onConflict: 'league_id,season,club_id,player_id' });
        if (error) throw error;
        summary.squadPlayersUpdated = rows.length;
      }
    }

    // 4. Record last_synced_at timestamp in sync_metadata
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
      mode: manualPayload ? 'manual-upsert' : 'router-live-sync',
      last_synced_at: nowIso,
      ...summary,
    });
  } catch (err) {
    console.error('[api/sync-football] error:', err?.message || err);
    return res.status(500).json({
      ok: false,
      error: err?.message || 'Sync failed.',
      warnings: summary.warnings,
    });
  }
}
