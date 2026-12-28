/**
 * /api/chat.js (Vercel Serverless Function)
 * Server-side proxy to universal-ai-search-router POST /api/chat.
 *
 * Security:
 * - Reads ROUTER_API_URL and ROUTER_SECRET_KEY strictly from server env.
 * - Zero AI API keys, search keys, or router secrets in frontend code.
 * - Enables `needSearch: true` automatically for live scores, player news,
 *   injuries, transfers, or recent form queries.
 */

const LIVE_SEARCH_KEYWORDS = [
  'latest',
  'score',
  'scores',
  'result',
  'results',
  'news',
  'injury',
  'injuries',
  'injured',
  'transfer',
  'transfers',
  'signing',
  'signings',
  'form',
  'recent',
  'today',
  'yesterday',
  'last match',
  'lineup',
  'predicted xi',
  'fixture',
  'fixtures',
  'who won',
];

const GUARDRAIL_RULES = [
  'SERVER GUARDRAILS (ALWAYS FOLLOW):',
  '- Respond in clean plain text only: NO ** bold asterisks, NO ### headings, NO |---| markdown tables.',
  '- Structure replies clearly: (1) Exact Numbers & Math Breakdown, (2) Tactical Explanation, (3) Clear Conclusion.',
  '- Never invent or recalculate GD (always use the exact GD provided in context).',
  '- Never claim a team has secured, clinched, or locked Top-2 or Top-4 while rival clubs still have games remaining and max possible points above them (unless CLINCHED: YES is explicitly provided).',
].join('\n');

function requiresLiveSearch(prompt = '') {
  const q = String(prompt).toLowerCase();
  return LIVE_SEARCH_KEYWORDS.some((kw) => q.includes(kw));
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed. Use POST /api/chat.' });
  }

  const routerUrl = process.env.ROUTER_API_URL?.trim();
  const routerSecret = process.env.ROUTER_SECRET_KEY?.trim();

  if (!routerUrl) {
    return res.status(503).json({
      error: 'AI router proxy is not configured yet. Set ROUTER_API_URL and ROUTER_SECRET_KEY in Vercel/Netlify environment variables.',
      content: null,
      providerUsed: null,
      modelUsed: null,
    });
  }

  let body = {};
  try {
    body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  } catch {
    return res.status(400).json({ error: 'Invalid JSON request body.' });
  }

  const prompt = String(body.prompt || '').trim();
  const incomingSystem = String(body.systemPrompt || '').trim();
  const needSearch = Boolean(body.needSearch) || requiresLiveSearch(prompt);
  const searchQuery = body.searchQuery ? String(body.searchQuery).trim() : undefined;

  if (!prompt) {
    return res.status(400).json({ error: 'A non-empty `prompt` is required.' });
  }

  const systemPrompt = incomingSystem
    ? `${incomingSystem}\n\n${GUARDRAIL_RULES}`
    : GUARDRAIL_RULES;

  const headers = { 'Content-Type': 'application/json' };
  if (routerSecret) {
    headers.Authorization = `Bearer ${routerSecret}`;
  }

  const payload = {
    task: 'indian-football-chat',
    prompt,
    systemPrompt,
    needSearch,
    ...(searchQuery ? { searchQuery } : {}),
  };

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 25000);

  try {
    const upstream = await fetch(routerUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    const data = await upstream.json().catch(() => ({}));

    if (!upstream.ok) {
      return res.status(upstream.status).json({
        error: data?.error || `Router returned HTTP ${upstream.status}`,
        content: null,
        providerUsed: null,
        modelUsed: null,
        search: data?.search || null,
      });
    }

    return res.status(200).json({
      content: data.content || '',
      providerUsed: data.providerUsed || null,
      modelUsed: data.modelUsed || null,
      latencyMs: data.latencyMs ?? null,
      usage: data.usage || null,
      search: data.search || null,
    });
  } catch (err) {
    const isAbort = err?.name === 'AbortError';
    return res.status(isAbort ? 504 : 502).json({
      error: isAbort
        ? 'AI router timed out. Please try again.'
        : 'Unable to reach AI router service.',
      content: null,
      providerUsed: null,
      modelUsed: null,
    });
  } finally {
    clearTimeout(timeout);
  }
}
