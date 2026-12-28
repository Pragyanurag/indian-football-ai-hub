/**
 * /api/sync-football.js (Vercel Serverless Function)
 * Triggered by GitHub Actions cron or Supabase pg_cron after match hours.
 *
 * Auth: Authorization: Bearer <SYNC_SECRET_KEY>
 * Env vars required (server-side only):
 *   - SUPABASE_URL
 *   - SUPABASE_SERVICE_ROLE_KEY
 *   - SYNC_SECRET_KEY
 *   - Optional: FOOTBALL_DATA_FEED_URL (JSON feed matching standings/fixtures/player_stats)
 */

import { createClient } from '@supabase/supabase-js';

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
    let payload = null;
    const feedUrl = process.env.FOOTBALL_DATA_FEED_URL?.trim();

    if (req.method === 'POST' && req.body) {
      payload = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body;
    } else if (feedUrl) {
      const feedRes = await fetch(feedUrl, { headers: { Accept: 'application/json' } });
      if (!feedRes.ok) {
        throw new Error(`Feed returned HTTP ${feedRes.status}`);
      }
      payload = await feedRes.json();
    }

    const summary = { standingsUpdated: 0, fixturesUpdated: 0, playersUpdated: 0 };

    if (Array.isArray(payload?.standings) && payload.standings.length > 0) {
      const rows = payload.standings.map((r) => ({
        ...r,
        updated_at: new Date().toISOString(),
      }));
      const { error } = await supabase
        .from('standings')
        .upsert(rows, { onConflict: 'league_id,season,club_id' });
      if (error) throw error;
      summary.standingsUpdated = rows.length;
    }

    if (Array.isArray(payload?.fixtures) && payload.fixtures.length > 0) {
      const rows = payload.fixtures.map((r) => ({
        ...r,
        updated_at: new Date().toISOString(),
      }));
      const { error } = await supabase
        .from('fixtures')
        .upsert(rows, { onConflict: 'id' });
      if (error) throw error;
      summary.fixturesUpdated = rows.length;
    }

    if (Array.isArray(payload?.player_stats) && payload.player_stats.length > 0) {
      const rows = payload.player_stats.map((r) => ({
        ...r,
        updated_at: new Date().toISOString(),
      }));
      const { error } = await supabase
        .from('player_stats')
        .upsert(rows, { onConflict: 'league_id,season,player_id' });
      if (error) throw error;
      summary.playersUpdated = rows.length;
    }

    // Touch health check row count when called as a keep-alive / cron ping
    const { count } = await supabase
      .from('standings')
      .select('id', { count: 'exact', head: true });

    return res.status(200).json({
      ok: true,
      mode: payload ? 'upsert' : 'heartbeat',
      standingsRows: count ?? 0,
      ...summary,
      syncedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error('[api/sync-football] error:', err?.message || err);
    return res.status(500).json({
      ok: false,
      error: err?.message || 'Sync failed.',
    });
  }
}
