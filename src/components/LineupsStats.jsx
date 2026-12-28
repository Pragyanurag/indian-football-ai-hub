import { useEffect, useMemo, useState } from 'react';
import { Trophy, Users, Camera, X, RotateCcw, ArrowLeftRight } from 'lucide-react';
import ClubLogo from './ClubLogo';
import { FORMATIONS } from '../data/leagues';
import { getClubSquad } from '../data/seedData';

const STAT_TABS = [
  { id: 'goals', label: 'Top Scorers' },
  { id: 'assists', label: 'Top Assists' },
  { id: 'cards', label: 'Cards (Y/R)' },
  { id: 'clean_sheets', label: 'Clean Sheets' },
];

export default function LineupsStats({ players, standings, clubMap, cloudSquads = {} }) {
  const [subMode, setSubMode] = useState('builder'); // 'stats' | 'builder'
  const [statTab, setStatTab] = useState('goals');

  // Single-club XI Builder state
  const [selectedClubId, setSelectedClubId] = useState('neufc');
  const selectedClub = clubMap[selectedClubId] || standings[0];
  const squadData = useMemo(() => {
    const syncedPlayers = cloudSquads[selectedClubId];
    if (Array.isArray(syncedPlayers) && syncedPlayers.length > 0) {
      return {
        defaultFormation: '4-2-3-1',
        source: 'supabase',
        players: syncedPlayers.map((p) => ({
          id: p.player_id,
          name: p.name,
          pos: p.position || 'MF',
          number: p.jersey_number || 'TBC',
          role: p.role || null,
          nationality: p.nationality || null,
          age: p.age ?? null,
        })),
      };
    }
    return {
      ...getClubSquad(selectedClubId, selectedClub?.club_name || selectedClubId.toUpperCase()),
      source: 'fallback',
    };
  }, [selectedClubId, selectedClub, cloudSquads]);

  const [formation, setFormation] = useState(squadData.defaultFormation || '4-2-3-1');
  const [pitchSlots, setPitchSlots] = useState(() =>
    assignInitialXI(squadData.players, FORMATIONS[squadData.defaultFormation || '4-2-3-1'])
  );
  const [selectedSlotIdx, setSelectedSlotIdx] = useState(null);
  const [selectedBenchId, setSelectedBenchId] = useState(null);
  const [screenshotView, setScreenshotView] = useState(false);

  // Reset XI cleanly when club changes
  useEffect(() => {
    const defForm = squadData.defaultFormation || '4-2-3-1';
    setFormation(defForm);
    setPitchSlots(assignInitialXI(squadData.players, FORMATIONS[defForm]));
    setSelectedSlotIdx(null);
    setSelectedBenchId(null);
  }, [selectedClubId, squadData]);

  // Toggle body class for Screenshot View so nav clutter hides cleanly
  useEffect(() => {
    document.body.classList.toggle('screenshot-mode', screenshotView);
    return () => document.body.classList.remove('screenshot-mode');
  }, [screenshotView]);

  const activeCoords = FORMATIONS[formation];

  const onPitchIds = useMemo(
    () => new Set(pitchSlots.filter(Boolean).map((p) => p.id)),
    [pitchSlots]
  );
  const benchPlayers = useMemo(
    () => squadData.players.filter((p) => !onPitchIds.has(p.id)),
    [squadData.players, onPitchIds]
  );

  function handleFormationChange(newFormation) {
    setFormation(newFormation);
    setSelectedSlotIdx(null);
    setSelectedBenchId(null);
    // Preserve current 11 starters cleanly
    setPitchSlots((prev) => {
      const current = prev.filter(Boolean);
      if (current.length === 11) return current;
      return assignInitialXI(squadData.players, FORMATIONS[newFormation]);
    });
  }

  function handleSlotTap(idx) {
    // If a bench player is selected, place them directly into this slot
    if (selectedBenchId) {
      const benchPlayer = squadData.players.find((p) => p.id === selectedBenchId);
      if (benchPlayer) {
        setPitchSlots((prev) => {
          const next = [...prev];
          next[idx] = benchPlayer;
          return next;
        });
      }
      setSelectedBenchId(null);
      setSelectedSlotIdx(null);
      return;
    }

    // Tap-to-swap between two pitch slots
    if (selectedSlotIdx === null) {
      setSelectedSlotIdx(idx);
    } else if (selectedSlotIdx === idx) {
      setSelectedSlotIdx(null);
    } else {
      setPitchSlots((prev) => {
        const next = [...prev];
        const tmp = next[selectedSlotIdx];
        next[selectedSlotIdx] = next[idx];
        next[idx] = tmp;
        return next;
      });
      setSelectedSlotIdx(null);
    }
  }

  function handleBenchTap(playerId) {
    if (selectedSlotIdx !== null) {
      const benchPlayer = squadData.players.find((p) => p.id === playerId);
      if (benchPlayer) {
        setPitchSlots((prev) => {
          const next = [...prev];
          next[selectedSlotIdx] = benchPlayer;
          return next;
        });
      }
      setSelectedSlotIdx(null);
      setSelectedBenchId(null);
      return;
    }
    setSelectedBenchId((prev) => (prev === playerId ? null : playerId));
  }

  // Optional desktop drag-and-drop
  function handleDragStart(e, payload) {
    e.dataTransfer.setData('text/plain', JSON.stringify(payload));
  }
  function handleDropOnSlot(e, targetIdx) {
    e.preventDefault();
    try {
      const data = JSON.parse(e.dataTransfer.getData('text/plain') || '{}');
      if (data.source === 'pitch' && typeof data.index === 'number') {
        setPitchSlots((prev) => {
          const next = [...prev];
          const tmp = next[data.index];
          next[data.index] = next[targetIdx];
          next[targetIdx] = tmp;
          return next;
        });
      } else if (data.source === 'bench' && data.playerId) {
        const bp = squadData.players.find((p) => p.id === data.playerId);
        if (bp) {
          setPitchSlots((prev) => {
            const next = [...prev];
            next[targetIdx] = bp;
            return next;
          });
        }
      }
      setSelectedSlotIdx(null);
      setSelectedBenchId(null);
    } catch {
      // ignore invalid drag payloads
    }
  }

  const leaderboard = useMemo(() => {
    const list = [...players];
    if (statTab === 'goals') {
      return list.filter((p) => p.goals > 0).sort((a, b) => b.goals - a.goals || b.assists - a.assists);
    }
    if (statTab === 'assists') {
      return list.filter((p) => p.assists > 0).sort((a, b) => b.assists - a.assists || b.goals - a.goals);
    }
    if (statTab === 'cards') {
      return list
        .filter((p) => p.yellow_cards > 0 || p.red_cards > 0)
        .sort((a, b) => (b.red_cards * 3 + b.yellow_cards) - (a.red_cards * 3 + a.yellow_cards));
    }
    return list
      .filter((p) => p.is_gk || p.clean_sheets > 0)
      .sort((a, b) => b.clean_sheets - a.clean_sheets);
  }, [players, statTab]);

  return (
    <div className={`tab-section ${screenshotView ? 'is-screenshot' : ''}`}>
      {/* Mode Switcher */}
      {!screenshotView && (
        <div className="segmented-toggle">
          <button
            type="button"
            className={subMode === 'builder' ? 'active' : ''}
            onClick={() => setSubMode('builder')}
          >
            <Users size={15} /> Predicted XI &amp; Sandbox
          </button>
          <button
            type="button"
            className={subMode === 'stats' ? 'active' : ''}
            onClick={() => setSubMode('stats')}
          >
            <Trophy size={15} /> Player Leaderboards
          </button>
        </div>
      )}

      {subMode === 'stats' && !screenshotView ? (
        <div className="stats-panel">
          <div className="chips-row">
            {STAT_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                className={`chip-btn ${statTab === t.id ? 'active-chip' : ''}`}
                onClick={() => setStatTab(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="leaderboard-list">
            {leaderboard.map((p, idx) => {
              const club = clubMap[p.club_id];
              return (
                <div
                  key={p.player_id}
                  className="lb-row"
                  style={{ '--club-accent': club?.primary_color || '#38bdf8' }}
                >
                  <span className="lb-rank">{idx + 1}</span>
                  <ClubLogo
                    clubId={p.club_id}
                    shortCode={club?.short_code || p.club_id}
                    primaryColor={club?.primary_color}
                    size={26}
                  />
                  <div className="lb-player">
                    <div className="lb-name">
                      <span className="jersey-tag">
                        {p.jersey_number === 'TBC' ? 'TBC' : `#${p.jersey_number}`}
                      </span>
                      {p.name}
                    </div>
                    <div className="lb-sub">
                      {club?.short_code || p.club_id.toUpperCase()} • {p.position} • {p.appearances} apps
                    </div>
                  </div>
                  <div className="lb-metric">
                    {statTab === 'goals' && <span className="stat-pill goal">{p.goals} G</span>}
                    {statTab === 'assists' && <span className="stat-pill assist">{p.assists} A</span>}
                    {statTab === 'clean_sheets' && <span className="stat-pill cs">{p.clean_sheets} CS</span>}
                    {statTab === 'cards' && (
                      <div className="card-counts">
                        <span className="card-badge yellow">{p.yellow_cards}</span>
                        <span className="card-badge red">{p.red_cards}</span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          <p className="footnote-note">
            Note: Unverified player jersey numbers are marked <strong>TBC</strong> — never invented.
          </p>
        </div>
      ) : (
        <div className={`builder-wrapper ${screenshotView ? 'screenshot-card' : ''}`}>
          {!screenshotView && (
            <div className="builder-controls">
              <div className="control-group">
                <label htmlFor="club-xi-select">Club (single-club tray)</label>
                <select
                  id="club-xi-select"
                  value={selectedClubId}
                  onChange={(e) => setSelectedClubId(e.target.value)}
                >
                  {standings.map((c) => (
                    <option key={c.club_id} value={c.club_id}>
                      {c.club_name} ({c.short_code})
                    </option>
                  ))}
                </select>
              </div>

              <div className="control-group">
                <label htmlFor="formation-select">Formation (11 players)</label>
                <select
                  id="formation-select"
                  value={formation}
                  onChange={(e) => handleFormationChange(e.target.value)}
                >
                  {Object.keys(FORMATIONS).map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
              </div>

              <div className="builder-actions">
                <button
                  type="button"
                  className="ghost-btn"
                  onClick={() => {
                    setPitchSlots(assignInitialXI(squadData.players, FORMATIONS[formation]));
                    setSelectedSlotIdx(null);
                    setSelectedBenchId(null);
                  }}
                  title="Reset XI"
                >
                  <RotateCcw size={15} /> Reset
                </button>
                <button
                  type="button"
                  className="accent-btn"
                  onClick={() => {
                    setSelectedSlotIdx(null);
                    setSelectedBenchId(null);
                    setScreenshotView(true);
                  }}
                >
                  <Camera size={15} /> Screenshot View
                </button>
              </div>
            </div>
          )}

          {screenshotView && (
            <div className="screenshot-top-bar">
              <div className="ss-club-title">
                <ClubLogo
                  clubId={selectedClub?.club_id}
                  shortCode={selectedClub?.short_code}
                  primaryColor={selectedClub?.primary_color}
                  size={30}
                />
                <span>
                  {selectedClub?.club_name} — {formation}
                </span>
              </div>
              <button
                type="button"
                className="exit-ss-btn"
                onClick={() => setScreenshotView(false)}
              >
                <X size={16} /> Exit
              </button>
            </div>
          )}

          {!screenshotView && (
            <div className="swap-hint">
              <ArrowLeftRight size={13} />
              <span>
                Tap any two players on the pitch to swap, or tap a bench player and a pitch slot. (Drag &amp; drop also works on desktop.)
              </span>
            </div>
          )}

          {/* Football Pitch */}
          <div
            className="pitch-board"
            style={{ '--team-color': selectedClub?.primary_color || '#e11d48' }}
          >
            {/* Pitch markings */}
            <div className="pitch-half-line" />
            <div className="pitch-center-circle" />
            <div className="pitch-box top" />
            <div className="pitch-box bottom" />

            {activeCoords.map((coord, idx) => {
              const player = pitchSlots[idx];
              const isSelected = selectedSlotIdx === idx;
              return (
                <button
                  key={`${formation}-${coord.slot}-${idx}`}
                  type="button"
                  draggable={!screenshotView && Boolean(player)}
                  onDragStart={(e) =>
                    handleDragStart(e, { source: 'pitch', index: idx })
                  }
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => handleDropOnSlot(e, idx)}
                  onClick={() => !screenshotView && handleSlotTap(idx)}
                  className={`pitch-node ${isSelected ? 'selected' : ''}`}
                  style={{ left: `${coord.x}%`, top: `${coord.y}%` }}
                >
                  <span className="node-shirt">
                    <span className="node-num">
                      {player?.number === 'TBC' ? 'TBC' : player?.number || '?'}
                    </span>
                  </span>
                  <span className="node-label">
                    {formatShortName(player?.name || coord.slot)}
                  </span>
                  <span className="node-pos">{coord.slot}</span>
                </button>
              );
            })}
          </div>

          {screenshotView && (
            <div className="screenshot-credit">
              {selectedClub?.short_code} Predicted XI • {formation} • Indian Football AI Hub
            </div>
          )}

          {/* Single-Club Squad Bench Tray */}
          {!screenshotView && (
            <div className="bench-tray">
              <div className="bench-head">
                <span>{selectedClub?.short_code} Squad Bench</span>
                <span className="bench-count">
                  {benchPlayers.length} available
                  {squadData.source === 'supabase'
                    ? ' • Synced from Supabase'
                    : squadData.isPlaceholder
                    ? ' • Placeholder TBC squad'
                    : ''}
                </span>
              </div>
              {benchPlayers.length === 0 ? (
                <p className="subtext">All available club players are on the pitch.</p>
              ) : (
                <div className="bench-list">
                  {benchPlayers.map((bp) => (
                    <button
                      key={bp.id}
                      type="button"
                      draggable
                      onDragStart={(e) =>
                        handleDragStart(e, { source: 'bench', playerId: bp.id })
                      }
                      onClick={() => handleBenchTap(bp.id)}
                      className={`bench-pill ${selectedBenchId === bp.id ? 'selected' : ''}`}
                    >
                      <span className="bp-num">
                        {bp.number === 'TBC' ? 'TBC' : `#${bp.number}`}
                      </span>
                      <span className="bp-name">{bp.name}</span>
                      <span className="bp-pos">{bp.pos}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function assignInitialXI(players, coords) {
  const used = new Set();
  const pick = (role) => {
    const match = players.find((p) => !used.has(p.id) && p.pos === role);
    if (match) {
      used.add(match.id);
      return match;
    }
    const any = players.find((p) => !used.has(p.id));
    if (any) {
      used.add(any.id);
      return any;
    }
    return null;
  };
  return coords.map((c) => pick(c.role));
}

function formatShortName(fullName = '') {
  const parts = fullName.trim().split(' ');
  if (parts.length <= 1) return fullName.slice(0, 12);
  if (parts[parts.length - 1] === '(TBC)') return parts[0].slice(0, 11);
  return parts[parts.length - 1].slice(0, 12);
}
