/**
 * /api/sync-football.js (Vercel Serverless Function)
 * Lightweight nightly sync that ONLY updates the 2026-27 ISL Points Table
 * (`standings`) via universal-ai-search-router (`needSearch: true`), keeping
 * execution fast and safely below Groq 8k TPM rate limits.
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

/**
 * Strips markdown code fences and extracts only the substring from the first
 * `{` or `[` to its matching closing `}` or `]` (respecting JSON strings/escapes).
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
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === openChar) depth += 1;
    else if (ch === closeChar) {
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

async function fetchStandingsFromRouter({ routerUrl, routerSecret }) {
  const headers = { 'Content-Type': 'application/json' };
  if (routerSecret) headers.Authorization = `Bearer ${routerSecret}`;

  const monthYear = new Date().toLocaleString('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  });
  const searchQuery = `Indian Super League 2026-27 points table standings ${monthYear}`;

  const systemPrompt =
    'Strict JSON extractor for Indian Super League (ISL) 2026-27. ' +
    'Output ONLY compact single-line minified valid JSON with no pretty printing, no markdown, no code fences, and no prose.';

  const prompt =
    `Using the latest ${monthYear} search results, return the 2026-27 ISL standings for ALL 13 clubs ` +
    '(Bengaluru FC, Chennaiyin FC, Churchill Brothers SC, East Bengal FC, FC Goa, Inter Kashi, Kerala Blasters FC, Mohun Bagan Super Giant, Mumbai City FC, NorthEast United FC, Odisha FC, Punjab FC, Sporting Club Delhi). ' +
    'Compact single-line JSON ONLY (exact keys: club,gp,w,d,l,gf,ga,gd,pts,form): ' +
    '{"standings":[{"club":"BFC","gp":0,"w":0,"d":0,"l":0,"gf":0,"ga":0,"gd":0,"pts":0,"form":"WWDLW"}]}';

  let lastErr = null;
  for (let attempt = 0; attempt <= 1; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25000);
    try {
      const res = await fetch(routerUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          task: 'indian-football-sync-standings',
          prompt,
          searchQuery,
          systemPrompt,
          needSearch: true,
          forceRefresh: attempt === 0,
          maxResults: 6,
          maxTokens: 2500,
          temperature: 0.1,
        }),
        signal: controller.signal,
      });

      const data = await res.json().catch(() => ({}));
      if (res.status === 429 || res.status >= 500) {
        lastErr = new Error(data?.error || `Router HTTP ${res.status}`);
        if (attempt < 1) {
          await sleep(1800);
          continue;
        }
        throw lastErr;
      }

      if (!res.ok || !data?.content) {
        throw new Error(data?.error || `Router HTTP ${res.status}`);
      }

      const parsed = extractJson(data.content);
      return Array.isArray(parsed?.standings)
        ? parsed.standings
        : Array.isArray(parsed)
        ? parsed
        : [];
    } catch (err) {
      lastErr = err?.name === 'AbortError' ? new Error('Router timed out after 22000ms') : err;
      if (attempt < 1 && /429|rate limit|timed out/i.test(lastErr.message)) {
        await sleep(1800);
        continue;
      }
      throw lastErr;
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastErr || new Error('Failed to fetch standings.');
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
    gdCorrections: 0,
  };

  try {
    let rawStandings = null;
    if (req.method === 'POST' && req.body) {
      const parsed = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body;
      if (Array.isArray(parsed?.standings) && parsed.standings.length > 0) {
        rawStandings = parsed.standings;
      }
    }

    if (!rawStandings) {
      if (!routerUrl) {
        return res.status(503).json({
          ok: false,
          error: 'ROUTER_API_URL is not configured for live standings sync.',
        });
      }
      rawStandings = await fetchStandingsFromRouter({ routerUrl, routerSecret });
    }

    const byClubId = new Map();
    for (const item of rawStandings) {
      const clubId = resolveClubId(item.club || item.club_id || item.club_name);
      if (!clubId) continue;
      const meta = CLUB_META[clubId];
      const w = Math.max(0, Number(item.w ?? item.won) || 0);
      const d = Math.max(0, Number(item.d ?? item.drawn) || 0);
      const l = Math.max(0, Number(item.l ?? item.lost) || 0);
      const gf = Math.max(0, Number(item.gf) || 0);
      const ga = Math.max(0, Number(item.ga) || 0);

      // Always compute gd = gf - ga deterministically in code
      const computedGd = gf - ga;
      if (item.gd !== undefined && Number(item.gd) !== computedGd) {
        summary.gdCorrections += 1;
      }
      item.gd = computedGd;

      const gp = w + d + l > 0 ? w + d + l : Math.max(0, Number(item.gp ?? item.played) || 0);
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
        form: normalizeForm(item.form),
        updated_at: nowIso,
      });
    }

    const rows = Array.from(byClubId.values());

    // Sanity check: never overwrite good Supabase data with incomplete/zeroed parses
    const allZeroGoals = rows.every((r) => r.gf === 0 && r.ga === 0);
    if (rows.length < 13 || allZeroGoals) {
      console.warn(
        `[api/sync-football] rejected update: clubs=${rows.length}/13, allZeroGoals=${allZeroGoals}`
      );
      return res.status(422).json({
        ok: false,
        error:
          rows.length < 13
            ? `Rejected incomplete standings update: expected 13 clubs, got ${rows.length}. Existing data preserved.`
            : 'Rejected invalid standings update: all gf/ga values were 0. Existing data preserved.',
        clubsReceived: rows.length,
        allZeroGoals,
        gdCorrections: summary.gdCorrections,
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
      mode: 'standings-only-sync',
      last_synced_at: nowIso,
      ...summary,
    });
  } catch (err) {
    console.error('[api/sync-football] error:', err?.message || err);
    return res.status(500).json({
      ok: false,
      error: err?.message || 'Standings sync failed.',
    });
  }
}
