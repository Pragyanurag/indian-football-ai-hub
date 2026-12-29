import { useEffect, useMemo, useRef, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCenter,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';
import {
  Trophy,
  Users,
  Camera,
  X,
  RotateCcw,
  ChevronRight,
  AlertTriangle,
  Share2,
  MessageCircle,
} from 'lucide-react';
import { toBlob } from 'html-to-image';
import ClubLogo from './ClubLogo';
import { FORMATIONS } from '../data/leagues';
import { getClubSquad } from '../data/seedData';
import { findPlayerStats, formatPitchName } from '../lib/playerUtils';
import { PlayerDetailsCard, TeamSummaryCard } from './PlayerDetailsCard';

const STAT_TABS = [
  { id: 'goals', label: 'Top Scorers' },
  { id: 'assists', label: 'Top Assists' },
  { id: 'cards', label: 'Cards (Y/R)' },
  { id: 'clean_sheets', label: 'Clean Sheets' },
];

function PitchSlotNode({
  idx,
  coord,
  player,
  isSelected,
  isGkMismatch,
  screenshotView,
  onSelect,
}) {
  const dragId = `pitch:${idx}`;
  const {
    attributes,
    listeners,
    setNodeRef: setDragRef,
    transform,
    isDragging,
  } = useDraggable({
    id: dragId,
    disabled: screenshotView || !player,
  });

  const { setNodeRef: setDropRef, isOver } = useDroppable({
    id: dragId,
    disabled: screenshotView,
  });

  const style = {
    left: `${coord.x}%`,
    top: `${coord.y}%`,
    transform: transform
      ? `translate(-50%, -50%) ${CSS.Translate.toString(transform)}`
      : 'translate(-50%, -50%)',
    opacity: isDragging ? 0.35 : 1,
  };

  return (
    <div ref={setDropRef} className={`pitch-slot-anchor ${isOver ? 'drop-over' : ''}`} style={style}>
      <button
        ref={setDragRef}
        type="button"
        className={`pitch-node hitbox ${isSelected ? 'selected' : ''} ${
          isGkMismatch ? 'gk-warning' : ''
        }`}
        onClick={(e) => {
          e.stopPropagation();
          if (!screenshotView && player) onSelect(player.id);
        }}
        {...listeners}
        {...attributes}
      >
        <span className="node-shirt">
          <span className="node-num">
            {player?.number === 'TBC' ? 'TBC' : player?.number || '?'}
          </span>
          {isGkMismatch && (
            <span className="gk-amber-dot" title="Non-GK in GK slot">
              <AlertTriangle size={9} />
            </span>
          )}
        </span>
        <span className="node-label">
          {formatPitchName(player?.name || coord.slot)}
        </span>
        <span className="node-pos">{coord.slot}</span>
      </button>
    </div>
  );
}

function BenchPlayerRow({ player, isSelected, onSelect, onOpenDetails }) {
  const dragId = `bench:${player.id}`;
  const {
    attributes,
    listeners,
    setNodeRef: setDragRef,
    transform,
    isDragging,
  } = useDraggable({ id: dragId });

  const { setNodeRef: setDropRef, isOver } = useDroppable({ id: dragId });

  const style = {
    transform: CSS.Translate.toString(transform),
    opacity: isDragging ? 0.4 : 1,
  };

  return (
    <div
      ref={setDropRef}
      className={`bench-row-wrap ${isOver ? 'drop-over' : ''} ${isSelected ? 'selected' : ''}`}
    >
      <button
        ref={setDragRef}
        type="button"
        style={style}
        className="bench-row-main"
        onClick={() => onSelect(player.id)}
        {...listeners}
        {...attributes}
      >
        <span className="bp-num">
          {player.number === 'TBC' ? 'TBC' : `#${player.number}`}
        </span>
        <span className="bp-name">{player.name}</span>
        <span className="bp-pos">{player.pos}</span>
      </button>
      <button
        type="button"
        className="bench-details-btn"
        onClick={(e) => {
          e.stopPropagation();
          onOpenDetails(player.id);
        }}
        aria-label={`View details for ${player.name}`}
      >
        <ChevronRight size={16} />
      </button>
    </div>
  );
}

export default function LineupsStats({ players, standings, clubMap, cloudSquads = {} }) {
  const [subMode, setSubMode] = useState('builder'); // 'stats' | 'builder'
  const [statTab, setStatTab] = useState('goals');

  const [selectedClubId, setSelectedClubId] = useState('neufc');
  const selectedClub = clubMap[selectedClubId] || standings[0];

  const squadData = useMemo(() => {
    const syncedPlayers = cloudSquads[selectedClubId];
    if (Array.isArray(syncedPlayers) && syncedPlayers.length > 0) {
      return {
        defaultFormation: '4-2-3-1',
        players: syncedPlayers.map((p) => ({
          id: p.player_id || p.id,
          name: p.name || p.full_name || p.display_name || 'Player',
          pos: p.position || 'MF',
          number: p.jersey_number || 'TBC',
          role: p.role || null,
          nationality: p.nationality || null,
          age: p.age ?? null,
        })),
      };
    }
    return getClubSquad(selectedClubId, selectedClub?.club_name || selectedClubId.toUpperCase());
  }, [selectedClubId, selectedClub, cloudSquads]);

  const [formation, setFormation] = useState(squadData.defaultFormation || '4-2-3-1');
  const [pitchSlots, setPitchSlots] = useState(() =>
    assignInitialXI(squadData.players, FORMATIONS[squadData.defaultFormation || '4-2-3-1'])
  );

  // Single source of truth for Select-First Dual-Action UX
  const [selectedPlayerId, setSelectedPlayerId] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeDragId, setActiveDragId] = useState(null);
  const [screenshotView, setScreenshotView] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [shareNote, setShareNote] = useState('');

  const pitchExportRef = useRef(null);
  // Swipe-to-dismiss tracking for mobile drawer
  const touchStartY = useRef(null);

  // Sensors for @dnd-kit/core (mobile-safe!)
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 5 } }),
    useSensor(KeyboardSensor)
  );

  // Reset XI cleanly when club changes
  useEffect(() => {
    const defForm = squadData.defaultFormation || '4-2-3-1';
    setFormation(defForm);
    setPitchSlots(assignInitialXI(squadData.players, FORMATIONS[defForm]));
    setSelectedPlayerId(null);
    setDrawerOpen(false);
  }, [selectedClubId, squadData]);

  // Esc clears selection & closes drawer
  useEffect(() => {
    function onKeyDown(e) {
      if (e.key === 'Escape') {
        setSelectedPlayerId(null);
        setDrawerOpen(false);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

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

  const playerById = useMemo(() => {
    const map = {};
    for (const p of squadData.players) map[p.id] = p;
    return map;
  }, [squadData.players]);

  const selectedPlayer = selectedPlayerId ? playerById[selectedPlayerId] || null : null;
  const selectedStats = useMemo(
    () => findPlayerStats(selectedPlayer, selectedClubId, players),
    [selectedPlayer, selectedClubId, players]
  );

  const selectedInGkSlot = Boolean(
    selectedPlayer &&
      pitchSlots[0]?.id === selectedPlayer.id &&
      String(selectedPlayer.pos || '').toUpperCase() !== 'GK'
  );

  function handleFormationChange(newFormation) {
    setFormation(newFormation);
    setSelectedPlayerId(null);
    setDrawerOpen(false);
    setPitchSlots((prev) => {
      const current = prev.filter(Boolean);
      if (current.length === 11) return current;
      return assignInitialXI(squadData.players, FORMATIONS[newFormation]);
    });
  }

  function swapPlayersById(idA, idB) {
    if (!idA || !idB || idA === idB) return;
    const pA = playerById[idA];
    const pB = playerById[idB];
    if (!pA || !pB) return;

    setPitchSlots((prev) => {
      const next = [...prev];
      const idxA = next.findIndex((p) => p?.id === idA);
      const idxB = next.findIndex((p) => p?.id === idB);

      if (idxA !== -1 && idxB !== -1) {
        next[idxA] = pB;
        next[idxB] = pA;
      } else if (idxA !== -1 && idxB === -1) {
        next[idxA] = pB;
      } else if (idxA === -1 && idxB !== -1) {
        next[idxB] = pA;
      }
      return next;
    });
  }

  // Select-only tap/click handler (swapping is drag-and-drop only)
  function handlePlayerClick(playerId) {
    if (selectedPlayerId === playerId) {
      setSelectedPlayerId(null);
      setDrawerOpen(false);
      return;
    }
    setSelectedPlayerId(playerId);
  }

  function handleOpenDetails(playerId) {
    setSelectedPlayerId(playerId);
    setDrawerOpen(true);
  }

  function handleDragStart(event) {
    setActiveDragId(String(event.active.id));
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(15);
      } catch {
        // ignore vibration permission errors
      }
    }
  }

  function handleDragCancel() {
    setActiveDragId(null);
  }

  function handleDragEnd(event) {
    const { active, over } = event;
    setActiveDragId(null);
    if (!over || active.id === over.id) return;

    const parseId = (raw) => {
      const str = String(raw);
      if (str.startsWith('pitch:')) {
        const idx = Number(str.slice(6));
        return pitchSlots[idx]?.id || null;
      }
      if (str.startsWith('bench:')) {
        return str.slice(6);
      }
      return null;
    };

    const aId = parseId(active.id);
    const bId = parseId(over.id);

    if (aId && bId) {
      swapPlayersById(aId, bId);
      setSelectedPlayerId(null);
      setDrawerOpen(false);
    }
  }

  function buildWhatsAppText() {
    const clubName = selectedClub?.club_name || selectedClubId.toUpperCase();
    const groups = { GK: [], DF: [], MF: [], FW: [] };
    activeCoords.forEach((coord, idx) => {
      const p = pitchSlots[idx];
      if (!p) return;
      const role = ['GK', 'DF', 'MF', 'FW'].includes(coord.role) ? coord.role : 'MF';
      groups[role].push(p.name);
    });

    const lines = [
      `My ${clubName} (${formation}) XI:`,
      groups.GK.length ? `GK: ${groups.GK.join(', ')}` : '',
      groups.DF.length ? `DEF: ${groups.DF.join(', ')}` : '',
      groups.MF.length ? `MID: ${groups.MF.join(', ')}` : '',
      groups.FW.length ? `FWD: ${groups.FW.join(', ')}` : '',
      '',
      'Build yours at https://indian-football-ai-hub.vercel.app',
    ].filter((l) => l !== '');

    return `https://wa.me/?text=${encodeURIComponent(lines.join('\n'))}`;
  }

  async function handleShareXI() {
    if (!pitchExportRef.current || sharing) return;
    setSharing(true);
    setShareNote('');

    const clubName = selectedClub?.club_name || selectedClubId.toUpperCase();
    const clubShort = (selectedClub?.short_code || selectedClubId).toUpperCase();
    const filename = `${clubShort}-${formation}-XI.png`;
    const caption = `My ${clubName} (${formation}) XI — build yours at https://indian-football-ai-hub.vercel.app`;

    try {
      const blob = await toBlob(pitchExportRef.current, {
        pixelRatio: 2,
        cacheBust: true,
        backgroundColor: '#0F2D6B',
      });
      if (!blob) throw new Error('Could not generate image');

      const file = new File([blob], filename, { type: 'image/png' });

      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [file] })
      ) {
        await navigator.share({
          files: [file],
          title: `${clubName} ${formation} XI`,
          text: caption,
        });
        setShareNote('Shared!');
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1500);
        setShareNote(`Saved ${filename} — tap WhatsApp Text to share with your group!`);
      }
    } catch (err) {
      if (err?.name !== 'AbortError') {
        setShareNote('Could not export image. Try Screenshot View instead.');
      }
    } finally {
      setSharing(false);
    }
  }

  const activeDragPlayer = useMemo(() => {
    if (!activeDragId) return null;
    if (activeDragId.startsWith('pitch:')) {
      return pitchSlots[Number(activeDragId.slice(6))] || null;
    }
    if (activeDragId.startsWith('bench:')) {
      return playerById[activeDragId.slice(6)] || null;
    }
    return null;
  }, [activeDragId, pitchSlots, playerById]);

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
            Unverified jersey numbers are marked <strong>TBC</strong>.
          </p>
        </div>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragStart={handleDragStart}
          onDragCancel={handleDragCancel}
          onDragEnd={handleDragEnd}
        >
          <div className={`builder-wrapper ${screenshotView ? 'screenshot-card' : ''}`}>
            {!screenshotView && (
              <div className="builder-controls">
                <div className="control-group">
                  <label htmlFor="club-xi-select">Club</label>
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
                  <label htmlFor="formation-select">Formation</label>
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
                    className="share-xi-btn"
                    onClick={handleShareXI}
                    disabled={sharing}
                  >
                    <Share2 size={14} /> {sharing ? 'Exporting…' : 'Share XI'}
                  </button>
                  <a
                    href={buildWhatsAppText()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="wa-text-btn"
                  >
                    <MessageCircle size={14} /> WhatsApp Text
                  </a>
                  <button
                    type="button"
                    className="ghost-btn"
                    onClick={() => {
                      setPitchSlots(assignInitialXI(squadData.players, FORMATIONS[formation]));
                      setSelectedPlayerId(null);
                      setDrawerOpen(false);
                    }}
                    title="Reset XI"
                  >
                    <RotateCcw size={14} /> Reset
                  </button>
                  <button
                    type="button"
                    className="accent-btn"
                    onClick={() => {
                      setSelectedPlayerId(null);
                      setDrawerOpen(false);
                      setScreenshotView(true);
                    }}
                  >
                    <Camera size={14} /> Screenshot View
                  </button>
                </div>
              </div>
            )}

            {shareNote && !screenshotView && (
              <div className="share-toast">
                <span>{shareNote}</span>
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

            <div className={`builder-layout ${screenshotView ? 'single-col' : ''}`}>
              {/* Left Column: Pitch + Substitutes */}
              <div className="builder-main-col">
                <div ref={pitchExportRef} className="pitch-export-frame">
                  <div
                    className="pitch-board"
                    style={{ '--team-color': selectedClub?.primary_color || '#0F2D6B' }}
                    onClick={() => {
                      setSelectedPlayerId(null);
                      setDrawerOpen(false);
                    }}
                  >
                    <div className="pitch-half-line" />
                    <div className="pitch-center-circle" />
                    <div className="pitch-box top" />
                    <div className="pitch-box bottom" />

                    {activeCoords.map((coord, idx) => {
                      const player = pitchSlots[idx];
                      const isSelected = Boolean(player && selectedPlayerId === player.id);
                      const isGkMismatch = Boolean(
                        idx === 0 && player && String(player.pos || '').toUpperCase() !== 'GK'
                      );
                      return (
                        <PitchSlotNode
                          key={`${formation}-${coord.slot}-${idx}`}
                          idx={idx}
                          coord={coord}
                          player={player}
                          isSelected={isSelected}
                          isGkMismatch={isGkMismatch}
                          screenshotView={screenshotView}
                          onSelect={handlePlayerClick}
                        />
                      );
                    })}
                  </div>

                  {/* Branded Export Footer inside capture container */}
                  <div className="pitch-export-footer">
                    <span className="pef-club">
                      {selectedClub?.club_name} • {formation}
                    </span>
                    <span className="pef-mark">
                      Built on indian-football-ai-hub.vercel.app
                    </span>
                  </div>
                </div>

                {!screenshotView && (
                  <div className="bench-tray">
                    <div className="bench-head">
                      <span>{selectedClub?.short_code} Substitutes</span>
                      <span className="bench-count">{benchPlayers.length} available</span>
                    </div>
                    {benchPlayers.length === 0 ? (
                      <p className="subtext">All available club players are on the pitch.</p>
                    ) : (
                      <div className="bench-rows">
                        {benchPlayers.map((bp) => (
                          <BenchPlayerRow
                            key={bp.id}
                            player={bp}
                            isSelected={selectedPlayerId === bp.id}
                            onSelect={handlePlayerClick}
                            onOpenDetails={handleOpenDetails}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Right Column (Desktop >= lg): Sticky Player Details / Team Summary */}
              {!screenshotView && (
                <aside className="builder-side-panel">
                  {selectedPlayer ? (
                    <PlayerDetailsCard
                      player={selectedPlayer}
                      club={selectedClub}
                      stats={selectedStats}
                      isOutOfPosition={selectedInGkSlot}
                      onClose={() => setSelectedPlayerId(null)}
                    />
                  ) : (
                    <TeamSummaryCard
                      club={selectedClub}
                      formation={formation}
                      squadCount={squadData.players.length}
                      benchCount={benchPlayers.length}
                    />
                  )}
                </aside>
              )}
            </div>
          </div>

          {/* Drag Overlay */}
          <DragOverlay dropAnimation={null}>
            {activeDragPlayer ? (
              <div
                className="drag-overlay-token"
                style={{ '--team-color': selectedClub?.primary_color || '#e11d48' }}
              >
                <span className="node-shirt">
                  <span className="node-num">
                    {activeDragPlayer.number === 'TBC' ? 'TBC' : activeDragPlayer.number}
                  </span>
                </span>
                <span className="node-label">{formatPitchName(activeDragPlayer.name)}</span>
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
      )}

      {/* Mobile (< lg): 64px Sticky Bottom Peek Bar */}
      {!screenshotView && subMode === 'builder' && selectedPlayer && !drawerOpen && (
        <div className="mobile-peek-bar">
          <div className="peek-info">
            <span className="peek-name">
              {selectedPlayer.name || selectedPlayer.full_name || selectedPlayer.display_name || 'Player'}
            </span>
            <span className="peek-meta">
              {selectedPlayer.number === 'TBC' ? 'TBC' : `#${selectedPlayer.number}`} •{' '}
              {selectedPlayer.pos}
            </span>
          </div>
          <button
            type="button"
            className="peek-details-btn"
            onClick={() => setDrawerOpen(true)}
          >
            Details
          </button>
        </div>
      )}

      {/* Mobile (< lg): Swipe-to-Dismiss Bottom Sheet Drawer */}
      {!screenshotView && subMode === 'builder' && selectedPlayer && drawerOpen && (
        <div
          className="drawer-backdrop"
          onClick={() => setDrawerOpen(false)}
        >
          <div
            className="bottom-sheet-drawer"
            onClick={(e) => e.stopPropagation()}
            onTouchStart={(e) => {
              touchStartY.current = e.touches[0].clientY;
            }}
            onTouchEnd={(e) => {
              if (touchStartY.current !== null) {
                const delta = e.changedTouches[0].clientY - touchStartY.current;
                if (delta > 60) setDrawerOpen(false);
              }
              touchStartY.current = null;
            }}
          >
            <div className="drawer-handle" />
            <PlayerDetailsCard
              player={selectedPlayer}
              club={selectedClub}
              stats={selectedStats}
              isOutOfPosition={selectedInGkSlot}
              onClose={() => setDrawerOpen(false)}
            />
          </div>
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
