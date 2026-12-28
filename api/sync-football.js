/**
 * /api/sync-football.js (Vercel Serverless Function)
 * Automatically fetches live 2026-27 ISL standings, fixtures, and club squads
 * using the existing universal-ai-search-router (`needSearch: true`), validates
 * all math (`gd === gf - ga`), and upserts into Supabase.
 *
 * Triggered nightly by GitHub Actions cron or Supabase pg_cron after match hours.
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

function parseJsonResponse(text = '') {
  const cleaned = String(text)
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
    throw new Error('Router returned non-JSON payload.');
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
  // Explicit IST offset (+05:30)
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

async function queryRouterJson({ routerUrl, routerSecret, prompt, searchQuery, systemPrompt }) {
  const headers = { 'Content-Type': 'application/json' };
  if (routerSecret) headers.Authorization = `Bearer ${routerSecret}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 35000);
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
        forceRefresh: true,
        maxResults: 8,
      }),
      signal: controller.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.content) {
      throw new Error(data?.error || `Router HTTP ${res.status}`);
    }
    return parseJsonResponse(data.content);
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

  const nowIso = new Date().toISOString();
  const summary = {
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

    // Automatic live fetch via universal-ai-search-router (needSearch: true)
    if (!manualPayload) {
      if (!routerUrl) {
        return res.status(503).json({
          ok: false,
          error: 'ROUTER_API_URL is not configured for live sync.',
        });
      }

      const jsonOnlySystem =
        'You are a strict JSON data extractor for Indian Super League (ISL) 2026-27. ' +
        'Return ONLY a single valid JSON object with NO markdown fences, NO prose, and NO comments. ' +
        'Use ONLY facts found in the web search results. Do NOT invent jersey numbers (use "TBC" if missing).';

      // a) Live 2026-27 ISL standings for all 13 clubs
      try {
        const standingsData = await queryRouterJson({
          routerUrl,
          routerSecret,
          searchQuery: 'ISL 2026-27 Indian Super League standings points table 13 clubs latest',
          systemPrompt: jsonOnlySystem,
          prompt:
            'Extract the latest 2026-27 ISL standings for all 13 clubs (Bengaluru FC, Chennaiyin FC, Churchill Brothers SC, East Bengal FC, FC Goa, Inter Kashi, Kerala Blasters FC, Mohun Bagan Super Giant, Mumbai City FC, NorthEast United FC, Odisha FC, Punjab FC, Sporting Club Delhi). ' +
            'Return JSON: {"standings":[{"club":"string","gp":number,"w":number,"d":number,"l":number,"gf":number,"ga":number,"gd":number,"pts":number,"form":["W","D","L"]}]}',
        });
        rawStandings = Array.isArray(standingsData?.standings) ? standingsData.standings : [];
      } catch (err) {
        summary.warnings.push(`standings_fetch: ${err.message}`);
      }

      // b) Upcoming 2026-27 ISL fixtures
      try {
        const fixturesData = await queryRouterJson({
          routerUrl,
          routerSecret,
          searchQuery: 'ISL 2026-27 upcoming fixtures schedule dates IST venue',
          systemPrompt: jsonOnlySystem,
          prompt:
            'Extract upcoming (and most recent completed) 2026-27 ISL fixtures from search results. ' +
            'Return JSON: {"fixtures":[{"date":"YYYY-MM-DD","time_ist":"19:30","home_team":"string","away_team":"string","venue":"string","status":"upcoming|completed","matchday":number,"home_score":null,"away_score":null}]}',
        });
        rawFixtures = Array.isArray(fixturesData?.fixtures) ? fixturesData.fixtures : [];
      } catch (err) {
        summary.warnings.push(`fixtures_fetch: ${err.message}`);
      }

      // c) Current 2026-27 ISL club squads/rosters
      try {
        const squadsData = await queryRouterJson({
          routerUrl,
          routerSecret,
          searchQuery: 'ISL 2026-27 club squads rosters players list Mohun Bagan Bengaluru NorthEast East Bengal FC Goa',
          systemPrompt: jsonOnlySystem,
          prompt:
            'Extract current 2026-27 ISL club squads found in search results (use "TBC" for any unverified jersey number). ' +
            'Return JSON: {"squads":[{"club":"string","players":[{"name":"string","position":"GK|DF|MF|FW","number":"TBC","role":"string"}]}]}',
        });
        rawSquads = Array.isArray(squadsData?.squads) ? squadsData.squads : [];
      } catch (err) {
        summary.warnings.push(`squads_fetch: ${err.message}`);
      }
    }

    // 1. Validate (gd === gf - ga) and upsert standings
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
        const expectedGd = gf - ga;
        if (item.gd !== undefined && Number(item.gd) !== expectedGd) {
          summary.gdCorrections += 1;
        }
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
            jersey_number: jersey !== undefined && jersey !== null && String(jersey).trim() !== '' ? String(jersey).trim() : 'TBC',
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
