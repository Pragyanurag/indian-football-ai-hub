import { useMemo, useState } from 'react';
import { Calendar, Clock, MapPin, Filter } from 'lucide-react';
import ClubLogo from './ClubLogo';
import { formatKickoffIST, formatSyncTimestampIST } from '../lib/supabase';

export default function Fixtures({ fixtures, clubMap, updatedAt }) {
  const [clubFilter, setClubFilter] = useState('all');
  const syncedLabel = formatSyncTimestampIST(updatedAt);

  const clubs = useMemo(
    () => Object.values(clubMap).sort((a, b) => a.club_name.localeCompare(b.club_name)),
    [clubMap]
  );

  const filtered = useMemo(() => {
    if (clubFilter === 'all') return fixtures;
    return fixtures.filter(
      (f) => f.home_club_id === clubFilter || f.away_club_id === clubFilter
    );
  }, [fixtures, clubFilter]);

  // Group by matchday (latest upcoming first or natural ascending)
  const grouped = useMemo(() => {
    const map = new Map();
    for (const f of filtered) {
      const key = f.matchday || 1;
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(f);
    }
    return Array.from(map.entries()).sort((a, b) => b[0] - a[0]);
  }, [filtered]);

  return (
    <div className="tab-section">
      <div className="section-header wrap">
        <div>
          <h2>Fixtures &amp; Results</h2>
          <p className="subtext">All kickoff times in IST • Filter by club</p>
          {syncedLabel && (
            <span className="sync-chip" style={{ display: 'inline-block', marginTop: 6 }}>
              Last synced: {syncedLabel}
            </span>
          )}
        </div>

        <label className="select-wrap">
          <Filter size={14} />
          <select
            value={clubFilter}
            onChange={(e) => setClubFilter(e.target.value)}
            aria-label="Filter fixtures by club"
          >
            <option value="all">All 13 Clubs</option>
            {clubs.map((c) => (
              <option key={c.club_id} value={c.club_id}>
                {c.club_name} ({c.short_code})
              </option>
            ))}
          </select>
        </label>
      </div>

      {grouped.length === 0 ? (
        <div className="empty-card">No fixtures match this club filter yet.</div>
      ) : (
        grouped.map(([matchday, list]) => (
          <div key={matchday} className="matchday-group">
            <div className="matchday-title">Matchday {matchday}</div>
            <div className="fixtures-grid">
              {list.map((fx) => {
                const home = clubMap[fx.home_club_id] || {
                  club_id: fx.home_club_id,
                  club_name: fx.home_club_id.toUpperCase(),
                  short_code: fx.home_club_id.toUpperCase(),
                  primary_color: '#334155',
                };
                const away = clubMap[fx.away_club_id] || {
                  club_id: fx.away_club_id,
                  club_name: fx.away_club_id.toUpperCase(),
                  short_code: fx.away_club_id.toUpperCase(),
                  primary_color: '#334155',
                };
                const { date, time } = formatKickoffIST(fx.kickoff_iso);
                const isDone = fx.status === 'completed';

                return (
                  <article key={fx.id} className={`fixture-card ${fx.status}`}>
                    <div className="fixture-top">
                      <span className="fx-date">
                        <Calendar size={12} /> {date}
                      </span>
                      <span className={`fx-badge ${fx.status}`}>
                        {isDone ? 'FT' : (
                          <>
                            <Clock size={11} /> {time}
                          </>
                        )}
                      </span>
                    </div>

                    <div className="fixture-matchup">
                      <div className="fx-team home">
                        <span className="fx-name">{home.short_code}</span>
                        <ClubLogo
                          clubId={home.club_id}
                          shortCode={home.short_code}
                          primaryColor={home.primary_color}
                          size={34}
                        />
                      </div>

                      <div className="fx-center">
                        {isDone ? (
                          <div className="score-pill">
                            <span>{fx.home_score}</span>
                            <span className="score-sep">–</span>
                            <span>{fx.away_score}</span>
                          </div>
                        ) : (
                          <span className="vs-pill">VS</span>
                        )}
                      </div>

                      <div className="fx-team away">
                        <ClubLogo
                          clubId={away.club_id}
                          shortCode={away.short_code}
                          primaryColor={away.primary_color}
                          size={34}
                        />
                        <span className="fx-name">{away.short_code}</span>
                      </div>
                    </div>

                    <div className="fixture-venue">
                      <MapPin size={12} />
                      <span>{fx.venue}</span>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        ))
      )}
    </div>
  );
}
