/**
 * Deterministic JS Math Engine for ISL 2026-27 (and future leagues).
 * Runs locally in the browser BEFORE calling /api/chat so points, GD, GR,
 * Max Possible Points, and Top 2 / Top 4 / Top 6 gaps are 100% exact.
 */

export function computeStandings(rawRows = [], defaultTotalGames = 24) {
  const computed = rawRows.map((row) => {
    const won = Number(row.won) || 0;
    const drawn = Number(row.drawn) || 0;
    const lost = Number(row.lost) || 0;
    const gf = Number(row.gf) || 0;
    const ga = Number(row.ga) || 0;
    const totalGames = Number(row.total_games) || defaultTotalGames;

    const played = won + drawn + lost;
    const pts = won * 3 + drawn;
    const gd = gf - ga;
    const gr = Math.max(0, totalGames - played);
    const maxPts = pts + gr * 3;
    const ppg = played > 0 ? Number((pts / played).toFixed(2)) : 0;

    return {
      ...row,
      played,
      won,
      drawn,
      lost,
      gf,
      ga,
      gd,
      pts,
      gr,
      maxPts,
      ppg,
      total_games: totalGames,
      form: Array.isArray(row.form) ? row.form.slice(-5) : [],
    };
  });

  computed.sort((a, b) => {
    if (b.pts !== a.pts) return b.pts - a.pts;
    if (b.gd !== a.gd) return b.gd - a.gd;
    if (b.gf !== a.gf) return b.gf - a.gf;
    return a.club_name.localeCompare(b.club_name);
  });

  const pos2 = computed[1] || null;
  const pos4 = computed[3] || null;
  const pos6 = computed[5] || null;

  return computed.map((row, idx) => {
    const pos = idx + 1;
    let zone = 'mid';
    if (pos <= 2) zone = 'semis';
    else if (pos <= 6) zone = 'playoffs';
    else if (pos === computed.length && computed.length >= 13) zone = 'relegation';

    return {
      ...row,
      pos,
      zone,
      gapTop2: pos2 ? row.pts - pos2.pts : 0,
      gapTop4: pos4 ? row.pts - pos4.pts : 0,
      gapTop6: pos6 ? row.pts - pos6.pts : 0,
      canMathematicallyReachTop2: pos2 ? row.maxPts >= pos2.pts : true,
      canMathematicallyReachTop4: pos4 ? row.maxPts >= pos4.pts : true,
      canMathematicallyReachTop6: pos6 ? row.maxPts >= pos6.pts : true,
    };
  });
}

export function formatSigned(n) {
  if (n > 0) return `+${n}`;
  return String(n);
}

/**
 * Generates an exact plain-text snapshot for the AI router systemPrompt.
 * Mentions specific clubs if the user question names them.
 */
export function buildMathSummary(standings, userQuestion = '') {
  const q = userQuestion.toLowerCase();
  const top6 = standings.slice(0, 6);
  const bottom = standings[standings.length - 1];

  const lines = [
    'EXACT COMPUTED ISL 2026-27 STANDINGS MATH (24 matches per club, W=3, D=1, L=0):',
    ...standings.map(
      (r) =>
        `#${r.pos} ${r.short_code} (${r.club_name}): P=${r.played}, W=${r.won}, D=${r.drawn}, L=${r.lost}, GF=${r.gf}, GA=${r.ga}, GD=${formatSigned(r.gd)}, Pts=${r.pts}, GR=${r.gr}, Max=${r.maxPts}, PPG=${r.ppg}, Form=${r.form.join('') || 'N/A'}`
    ),
    '',
    'THRESHOLD GAPS:',
    top6[1] ? `- Top 2 cutoff (#2 ${top6[1].short_code}): ${top6[1].pts} pts (${top6[1].gr} GR, Max ${top6[1].maxPts})` : '',
    top6[3] ? `- Top 4 cutoff (#4 ${top6[3].short_code}): ${top6[3].pts} pts (${top6[3].gr} GR, Max ${top6[3].maxPts})` : '',
    top6[5] ? `- Top 6 cutoff (#6 ${top6[5].short_code}): ${top6[5].pts} pts (${top6[5].gr} GR, Max ${top6[5].maxPts})` : '',
    bottom ? `- Relegation zone (#${bottom.pos} ${bottom.short_code}): ${bottom.pts} pts (${bottom.gr} GR, Max ${bottom.maxPts})` : '',
  ].filter(Boolean);

  // Add focused club breakdown for any mentioned club
  const mentioned = standings.filter(
    (r) =>
      q.includes(r.short_code.toLowerCase()) ||
      q.includes(r.club_name.toLowerCase()) ||
      q.includes(r.club_name.split(' ')[0].toLowerCase())
  );

  if (mentioned.length > 0) {
    lines.push('', 'FOCUSED CLUB MATH:');
    for (const c of mentioned) {
      lines.push(
        `- ${c.club_name} (${c.short_code}): Pos #${c.pos}, Pts ${c.pts}, GD ${formatSigned(c.gd)}, GR ${c.gr}, Max ${c.maxPts}. ` +
          `Gap vs Top 2: ${formatSigned(c.gapTop2)} pts. Gap vs Top 4: ${formatSigned(c.gapTop4)} pts. Gap vs Top 6: ${formatSigned(c.gapTop6)} pts.`
      );
    }
  }

  return lines.join('\n');
}

export function buildSystemPrompt(mathSummary) {
  return [
    'You are the Indian Football AI Hub analyst specializing in ISL 2026-27.',
    'STRICT RULES:',
    '1. Always use the EXACT numbers provided in the deterministic math summary below. NEVER recompute or guess points, GD, GR, or max possible points.',
    '2. Never invent player jersey numbers — if unknown, write TBC.',
    '3. Keep replies crisp, structured, mobile-friendly, and fan-focused (bullet points, bold key numbers).',
    '4. Zones in the 13-club ISL 2026-27 table: #1-2 Direct Semi-Finals, #3-6 Playoffs, #13 Relegation.',
    '',
    mathSummary,
  ].join('\n');
}

export function shouldUseWebSearch(question = '') {
  const q = question.toLowerCase();
  const keywords = ['latest', 'news', 'injury', 'transfer', 'today', 'yesterday', 'lineup', 'predicted xi', 'fixture', 'score', 'result', 'who won', 'signing'];
  return keywords.some((kw) => q.includes(kw));
}
