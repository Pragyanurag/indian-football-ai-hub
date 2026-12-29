const SUFFIXES = new Set(['jr', 'jr.', 'sr', 'sr.', 'ii', 'iii', 'iv', 'v']);

/**
 * Formats a player's full name for compact Pitch / Lineup nodes:
 * - 1-word name ("Apuia") -> "Apuia"
 * - Multi-word ("Pragyanurag Das") -> "P. Das"
 * - Suffix-aware ("Carlos Silva Jr.") -> "C. Silva Jr."
 */
export function formatPitchName(fullName = '') {
  const cleaned = String(fullName || '').replace(/\(TBC\)/gi, '').trim();
  if (!cleaned) return '';
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0];

  const firstInitial = parts[0][0].toUpperCase();
  const lastToken = parts[parts.length - 1];
  if (parts.length >= 3 && SUFFIXES.has(lastToken.toLowerCase())) {
    const surname = parts[parts.length - 2];
    return `${firstInitial}. ${surname} ${lastToken}`;
  }
  return `${firstInitial}. ${lastToken}`;
}

/**
 * Normalizes a name for strict matching (lowercased, accents stripped, trimmed).
 */
export function normalizeName(name = '') {
  return String(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function getNormalizedLastName(name = '') {
  const parts = normalizeName(name).split(' ').filter(Boolean);
  if (parts.length === 0) return '';
  if (parts.length >= 2 && SUFFIXES.has(parts[parts.length - 1])) {
    return parts[parts.length - 2];
  }
  return parts[parts.length - 1];
}

export function getSofaScoreUrl(playerName = '', clubName = '') {
  return `https://www.google.com/search?q=${encodeURIComponent(
    `site:sofascore.com/football/player ${String(playerName || '').trim()} ${String(clubName || '').trim()}`.trim()
  )}`;
}

/**
 * Looks up a player's 2026-27 stat row scoped strictly to their club.
 */
export function findPlayerStats(player, clubId, allStats = []) {
  if (!player || !Array.isArray(allStats)) return null;
  const targetNorm = normalizeName(player.name);
  const targetLast = getNormalizedLastName(player.name);
  const targetNum =
    player.number && player.number !== 'TBC' ? String(player.number).trim() : null;

  const clubRows = allStats.filter((s) => s.club_id === clubId);

  // 1) Exact normalized full name match within the same club
  const exact = clubRows.find((s) => normalizeName(s.name) === targetNorm);
  if (exact) return exact;

  // 2) Exact jersey number + normalized last name match within the same club
  if (targetNum && targetLast) {
    const byNumLast = clubRows.find(
      (s) =>
        s.jersey_number &&
        s.jersey_number !== 'TBC' &&
        String(s.jersey_number).trim() === targetNum &&
        getNormalizedLastName(s.name) === targetLast
    );
    if (byNumLast) return byNumLast;
  }

  return null;
}

export function formatRelativeDate(isoString) {
  if (!isoString) return '';
  try {
    const dt = new Date(isoString);
    if (Number.isNaN(dt.getTime())) return '';
    return dt.toLocaleDateString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: 'numeric',
      month: 'short',
    });
  } catch {
    return '';
  }
}
