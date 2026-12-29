import { ExternalLink, ShieldAlert, X } from 'lucide-react';
import ClubLogo from './ClubLogo';
import { getSofaScoreUrl } from '../lib/playerUtils';

export function PlayerDetailsCard({ player, club, stats, isOutOfPosition = false, onClose }) {
  if (!player) return null;

  const fullName = player.name || player.full_name || player.display_name || 'Player';
  const isGk = String(player.pos || '').toUpperCase() === 'GK' || Boolean(stats?.is_gk);
  const hasStats = Boolean(
    stats &&
      ((stats.appearances ?? 0) > 0 ||
        (stats.goals ?? 0) > 0 ||
        (stats.assists ?? 0) > 0 ||
        (stats.clean_sheets ?? 0) > 0 ||
        (stats.saves ?? 0) > 0 ||
        (stats.minutes ?? 0) > 0)
  );

  const statItems = isGk
    ? [
        { label: 'Matches', value: hasStats ? stats.appearances ?? 0 : '—' },
        { label: 'Clean Sheets', value: hasStats ? stats.clean_sheets ?? 0 : '—' },
        { label: 'Saves', value: hasStats ? stats.saves ?? 0 : '—' },
        { label: 'Minutes', value: hasStats ? stats.minutes ?? 0 : '—' },
      ]
    : [
        { label: 'Matches', value: hasStats ? stats.appearances ?? 0 : '—' },
        { label: 'Goals', value: hasStats ? stats.goals ?? 0 : '—' },
        { label: 'Assists', value: hasStats ? stats.assists ?? 0 : '—' },
        { label: 'Minutes', value: hasStats ? stats.minutes ?? 0 : '—' },
      ];

  const sofaScoreUrl = getSofaScoreUrl(fullName, club?.club_name || '');

  return (
    <div className="pd-card">
      <div className="pd-header">
        <ClubLogo
          clubId={club?.club_id}
          shortCode={club?.short_code}
          primaryColor={club?.primary_color}
          size={40}
        />
        <div className="pd-identity">
          <h3 className="pd-name">{fullName}</h3>
          <p className="pd-club">{club?.club_name}</p>
          <div className="pd-chips">
            <span className="pd-chip jersey">
              {player.number === 'TBC' ? 'TBC' : `#${player.number}`}
            </span>
            <span className="pd-chip pos">{player.role || player.pos}</span>
            {player.nationality && (
              <span className="pd-chip">{player.nationality}</span>
            )}
          </div>
        </div>
        {onClose && (
          <button type="button" className="pd-close" onClick={onClose} aria-label="Close player details">
            <X size={16} />
          </button>
        )}
      </div>

      {isOutOfPosition && (
        <div className="pd-oop-alert">
          <ShieldAlert size={14} />
          <span>Outfield player placed in GK slot</span>
        </div>
      )}

      <div className="pd-stats-grid">
        {statItems.map((st) => (
          <div key={st.label} className="pd-stat-tile">
            <span className="pd-stat-val">{st.value}</span>
            <span className="pd-stat-lbl">{st.label}</span>
          </div>
        ))}
      </div>

      {!hasStats && (
        <p className="pd-missing-note">2026–27 stats not available yet</p>
      )}

      <div className="pd-footer">
        <a
          href={sofaScoreUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="pd-sofascore-link"
        >
          More stats on SofaScore <ExternalLink size={11} />
        </a>
      </div>
    </div>
  );
}

export function TeamSummaryCard({ club, formation, squadCount, benchCount }) {
  if (!club) return null;
  return (
    <div className="pd-card team-summary">
      <div className="pd-header">
        <ClubLogo
          clubId={club.club_id}
          shortCode={club.short_code}
          primaryColor={club.primary_color}
          size={40}
        />
        <div className="pd-identity">
          <h3 className="pd-name">{club.club_name}</h3>
          <p className="pd-club">ISL 2026–27 • {formation}</p>
        </div>
      </div>

      <div className="pd-stats-grid">
        <div className="pd-stat-tile">
          <span className="pd-stat-val">#{club.pos ?? '—'}</span>
          <span className="pd-stat-lbl">Table Pos</span>
        </div>
        <div className="pd-stat-tile">
          <span className="pd-stat-val">{club.pts ?? '—'}</span>
          <span className="pd-stat-lbl">Points</span>
        </div>
        <div className="pd-stat-tile">
          <span className="pd-stat-val">{squadCount}</span>
          <span className="pd-stat-lbl">Squad Size</span>
        </div>
        <div className="pd-stat-tile">
          <span className="pd-stat-val">{benchCount}</span>
          <span className="pd-stat-lbl">On Bench</span>
        </div>
      </div>

      <p className="pd-missing-note">
        Click any player to view 2026–27 details, or click/drag two players to swap positions.
      </p>
    </div>
  );
}
