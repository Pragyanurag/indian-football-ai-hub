import { useState } from 'react';
import { Send, Sparkles, TrendingUp, AlertCircle } from 'lucide-react';
import {
  buildMathSummary,
  buildSystemPrompt,
  formatSigned,
  shouldUseWebSearch,
} from '../lib/mathEngine';

const QUICK_CHIPS = [
  {
    label: 'NEUFC Top 2 math',
    prompt: 'Break down NorthEast United FC (NEUFC) Top 2 and Top 4 qualification math based on current standings, games remaining, and max possible points.',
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

  async function askAssistant(question, forceSearch) {
    const trimmed = question.trim();
    if (!trimmed || loading) return;

    setError('');
    setInput('');
    setLoading(true);

    const mathSummary = buildMathSummary(standings, trimmed);
    const systemPrompt = buildSystemPrompt(mathSummary);
    const needSearch = typeof forceSearch === 'boolean' ? forceSearch : shouldUseWebSearch(trimmed);

    setMessages((prev) => [
      ...prev,
      { id: Date.now(), role: 'user', text: trimmed },
    ]);

    const statSnapshot = players
      .slice(0, 10)
      .map((p) => `${p.name} (${p.club_id.toUpperCase()}): ${p.goals}G ${p.assists}A ${p.clean_sheets}CS`)
      .join(' | ');

    const enrichedPrompt = `${trimmed}\n\n[Season stats: ${statSnapshot}]`;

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
        setError('Live assistant is temporarily unavailable — showing current table numbers below.');
        setMessages((prev) => [
          ...prev,
          {
            id: Date.now() + 1,
            role: 'assistant',
            text: buildQuickMathReply(standings, trimmed),
          },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          {
            id: Date.now() + 1,
            role: 'assistant',
            text: data.content,
            sources: data.search?.results || [],
          },
        ]);
      }
    } catch {
      setError('Unable to connect right now — showing current table numbers below.');
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now() + 1,
          role: 'assistant',
          text: buildQuickMathReply(standings, trimmed),
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="tab-section">
      {/* Compact Season Snapshot */}
      <div className="math-strip">
        <div className="math-strip-head">
          <TrendingUp size={15} />
          <span>ISL 2026–27 Race Snapshot (24 Matches)</span>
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
            onClick={() => askAssistant(chip.prompt, chip.search)}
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
              Get qualification math, team form breakdowns, Golden Boot updates, and matchday previews using the latest season numbers.
            </p>
          </div>
        ) : (
          messages.map((m) => (
            <div key={m.id} className={`chat-bubble ${m.role}`}>
              <div className="bubble-body">
                {m.role === 'assistant' ? formatChatText(m.text) : m.text}
              </div>
              {m.sources?.length > 0 && (
                <div className="source-links">
                  {m.sources.slice(0, 3).map((s, idx) => (
                    <a key={idx} href={s.url} target="_blank" rel="noopener noreferrer">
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
            Analyzing latest ISL numbers…
          </div>
        )}
      </div>

      {/* Input Form */}
      <form
        className="chat-input-bar"
        onSubmit={(e) => {
          e.preventDefault();
          askAssistant(input);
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
        .replace(/`([^`]*)`/g, '$1')
        .replace(/\b(supabase|database|extracted from|api tag|router)\b/gi, (m) =>
          m.toLowerCase() === 'extracted from' ? 'based on' : ''
        );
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

function buildQuickMathReply(standings, question) {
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
    'Current Top-2 and Top-4 points cutoffs are temporary snapshots. With games remaining for rival clubs, no team has mathematically secured qualification yet.',
    '',
    '3) Clear Conclusion',
    'Every match in this stretch directly shifts the race — keep an eye on games remaining and goal difference.'
  );
  return lines.join('\n');
}
