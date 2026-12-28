import { useState } from 'react';
import { Send, Sparkles, Calculator, Globe, Database, AlertCircle } from 'lucide-react';
import {
  buildMathSummary,
  buildSystemPrompt,
  formatSigned,
  shouldUseWebSearch,
} from '../lib/mathEngine';

const QUICK_CHIPS = [
  {
    label: 'NEUFC Top 2 math',
    prompt: 'Break down NorthEast United FC (NEUFC) Top 2 and Top 4 qualification math based on exact current standings, GR, and Max Possible Points.',
    search: false,
  },
  {
    label: 'Bengaluru FC Top 4 check',
    prompt: 'Check Bengaluru FC (BFC) Top 2 and Top 4 position using exact points, GD, games remaining, and max possible points.',
    search: false,
  },
  {
    label: 'Golden Boot & Assists race',
    prompt: 'Compare the top scorers and assist leaders in ISL 2026-27 so far.',
    search: false,
  },
  {
    label: 'NEUFC vs BFC predicted XI',
    prompt: 'Preview a tactical matchup between NEUFC and Bengaluru FC predicted XIs. Never invent unverified jersey numbers.',
    search: true,
  },
];

export default function ChatAnalyzer({ standings, players }) {
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState([]);
  const [error, setError] = useState('');

  const top2 = standings[1];
  const top4 = standings[3];
  const neufc = standings.find((s) => s.club_id === 'neufc');
  const bfc = standings.find((s) => s.club_id === 'bfc');

  async function askRouter(question, forceSearch) {
    const trimmed = question.trim();
    if (!trimmed || loading) return;

    setError('');
    setInput('');
    setLoading(true);

    const mathSummary = buildMathSummary(standings, trimmed);
    const systemPrompt = buildSystemPrompt(mathSummary);
    const needSearch = typeof forceSearch === 'boolean' ? forceSearch : shouldUseWebSearch(trimmed);

    const userMsg = {
      id: Date.now(),
      role: 'user',
      text: trimmed,
      needSearch,
    };
    setMessages((prev) => [...prev, userMsg]);

    // Build compact player stat context snippet for stat comparisons
    const statSnapshot = players
      .slice(0, 10)
      .map((p) => `${p.name} (${p.club_id.toUpperCase()}): ${p.goals}G ${p.assists}A ${p.clean_sheets}CS`)
      .join(' | ');

    const enrichedPrompt = `${trimmed}\n\n[Local stat snapshot: ${statSnapshot}]`;

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          task: 'indian-football-chat',
          prompt: enrichedPrompt,
          systemPrompt,
          needSearch,
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok || !data?.content) {
        const msg =
          data?.error ||
          'AI Router proxy (/api/chat) is not connected in local preview yet. Set ROUTER_API_URL and ROUTER_SECRET_KEY in Vercel/Netlify env vars.';
        setError(msg);
        setMessages((prev) => [
          ...prev,
          {
            id: Date.now() + 1,
            role: 'assistant',
            isFallback: true,
            text: buildOfflineMathReply(standings, trimmed),
            meta: {
              providerUsed: 'local-math-engine',
              modelUsed: 'deterministic-js',
              cached: false,
              searchUsed: false,
            },
          },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          {
            id: Date.now() + 1,
            role: 'assistant',
            text: data.content,
            meta: {
              providerUsed: data.providerUsed || 'router',
              modelUsed: data.modelUsed || 'auto',
              latencyMs: data.latencyMs,
              cached: Boolean(data.search?.cached),
              searchUsed: needSearch,
              sources: data.search?.results || [],
            },
          },
        ]);
      }
    } catch {
      setError('Could not reach /api/chat — showing exact local JS Math Engine breakdown instead.');
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now() + 1,
          role: 'assistant',
          isFallback: true,
          text: buildOfflineMathReply(standings, trimmed),
          meta: {
            providerUsed: 'local-math-engine',
            modelUsed: 'deterministic-js',
            cached: false,
            searchUsed: false,
          },
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="tab-section">
      {/* Deterministic Math Snapshot Bar */}
      <div className="math-strip">
        <div className="math-strip-head">
          <Calculator size={15} />
          <span>Exact Local Math Engine Active (24 Games)</span>
        </div>
        <div className="math-pills">
          {bfc && (
            <div className="math-pill">
              <span className="mp-label">BFC #{bfc.pos}</span>
              <span className="mp-val">{bfc.pts} pts • GR {bfc.gr} • Max {bfc.maxPts}</span>
            </div>
          )}
          {neufc && (
            <div className="math-pill">
              <span className="mp-label">NEUFC #{neufc.pos}</span>
              <span className="mp-val">{neufc.pts} pts • Gap T2: {formatSigned(neufc.gapTop2)}</span>
            </div>
          )}
          {top2 && (
            <div className="math-pill">
              <span className="mp-label">Top 2 Line</span>
              <span className="mp-val">{top2.short_code} ({top2.pts} pts)</span>
            </div>
          )}
          {top4 && (
            <div className="math-pill">
              <span className="mp-label">Top 4 Line</span>
              <span className="mp-val">{top4.short_code} ({top4.pts} pts)</span>
            </div>
          )}
        </div>
      </div>

      {/* Quick Chips */}
      <div className="chips-row">
        {QUICK_CHIPS.map((chip) => (
          <button
            key={chip.label}
            type="button"
            className="chip-btn"
            onClick={() => askRouter(chip.prompt, chip.search)}
            disabled={loading}
          >
            <Sparkles size={13} />
            {chip.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="info-banner">
          <AlertCircle size={15} />
          <span>{error}</span>
        </div>
      )}

      {/* Conversation Feed */}
      <div className="chat-feed">
        {messages.length === 0 ? (
          <div className="empty-card">
            <Sparkles size={24} className="accent-icon" />
            <h3>Ask anything about ISL 2026–27</h3>
            <p>
              Points, GD, Games Remaining (out of 24), Max Possible Points, and Top 2 / 4 / 6 gaps are computed locally before calling the AI router.
            </p>
          </div>
        ) : (
          messages.map((m) => (
            <div key={m.id} className={`chat-bubble ${m.role}`}>
              <div className="bubble-body">
                {m.role === 'assistant' ? formatChatText(m.text) : m.text}
              </div>
              {m.meta && (
                <div className="bubble-meta">
                  <span className="meta-tag">
                    <Database size={11} />
                    {m.meta.providerUsed}
                    {m.meta.modelUsed ? ` · ${m.meta.modelUsed}` : ''}
                  </span>
                  {m.meta.latencyMs != null && (
                    <span className="meta-tag">{m.meta.latencyMs}ms</span>
                  )}
                  <span className={`meta-tag ${m.meta.cached ? 'cached' : ''}`}>
                    <Globe size={11} />
                    {m.meta.searchUsed
                      ? m.meta.cached
                        ? 'Search (Cached)'
                        : 'Search (Live)'
                      : 'Math Only (0 Search)'}
                  </span>
                </div>
              )}
              {m.meta?.sources?.length > 0 && (
                <div className="source-links">
                  {m.meta.sources.slice(0, 3).map((s, idx) => (
                    <a key={idx} href={s.url} target="_blank" rel="noreferrer">
                      [{idx + 1}] {s.title}
                    </a>
                  ))}
                </div>
              )}
            </div>
          ))
        )}
        {loading && (
          <div className="chat-bubble assistant loading-bubble">
            Computing exact table math &amp; querying router…
          </div>
        )}
      </div>

      {/* Input Form */}
      <form
        className="chat-input-bar"
        onSubmit={(e) => {
          e.preventDefault();
          askRouter(input);
        }}
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about Top 2 math, fixtures, player stats…"
          aria-label="Ask Indian Football AI Hub"
        />
        <button type="submit" disabled={loading || !input.trim()} aria-label="Send question">
          <Send size={17} />
        </button>
      </form>
    </div>
  );
}

function formatChatText(raw = '') {
  return String(raw)
    .split('\n')
    .filter((line) => !/^\s*\|?[\s:-]+\|[\s|:-]*$/.test(line))
    .map((line) => {
      let cleaned = line
        .replace(/^#{1,6}\s+/, '')
        .replace(/\*\*(.*?)\*\*/g, '$1')
        .replace(/__(.*?)__/g, '$1')
        .replace(/`([^`]*)`/g, '$1');
      if (cleaned.trim().startsWith('|') && cleaned.trim().endsWith('|')) {
        cleaned = cleaned
          .trim()
          .slice(1, -1)
          .split('|')
          .map((cell) => cell.trim())
          .filter(Boolean)
          .join(' • ');
      }
      return cleaned.replace(/<br\s*\/?>/gi, '; ');
    })
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function buildOfflineMathReply(standings, question) {
  const q = question.toLowerCase();
  const genericTokens = new Set(['fc', 'sc', 'club', 'sporting', 'united', 'super', 'inter']);
  const matched = standings.filter((s) => {
    if (new RegExp(`\\b${s.short_code.toLowerCase()}\\b`).test(q)) return true;
    if (q.includes(s.club_name.toLowerCase())) return true;
    const first = s.club_name.split(' ')[0].toLowerCase();
    return !genericTokens.has(first) && first.length >= 3 && new RegExp(`\\b${first}\\b`).test(q);
  });
  const targets = matched.length > 0 ? matched : standings.slice(0, 4);

  const lines = ['1) Exact Numbers & Math Breakdown'];
  for (const c of targets) {
    lines.push(
      `• #${c.pos} ${c.club_name} (${c.short_code}): ${c.pts} pts (${c.won}W ${c.drawn}D ${c.lost}L, GD ${formatSigned(c.gd)}), GR ${c.gr}/24, Max ${c.maxPts} pts`
    );
    lines.push(
      `  Current gaps — Top 2: ${formatSigned(c.gapTop2)} pts, Top 4: ${formatSigned(c.gapTop4)} pts, Top 6: ${formatSigned(c.gapTop6)} pts`
    );
    lines.push(
      `  Clinched? Top 2: ${c.isTop2Clinched ? 'YES' : `NO (needs ${c.ptsNeededToClinchTop2} more pts)`} | Top 4: ${c.isTop4Clinched ? 'YES' : `NO (needs ${c.ptsNeededToClinchTop4} more pts)`}`
    );
  }
  lines.push(
    '',
    '2) Tactical Explanation',
    'Current Top-2 and Top-4 points cutoffs are temporary snapshots. With 14–15 games remaining for rival clubs, no team has mathematically secured qualification yet.',
    '',
    '3) Clear Conclusion',
    'Connect ROUTER_API_URL & ROUTER_SECRET_KEY in Vercel/Netlify env vars to enable full live AI tactical analysis alongside these exact calculations.'
  );
  return lines.join('\n');
}
