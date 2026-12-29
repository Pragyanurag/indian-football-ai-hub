import { ExternalLink, Newspaper } from 'lucide-react';
import ClubLogo from './ClubLogo';
import { formatSigned } from '../lib/mathEngine';
import { formatSyncTimestampIST } from '../lib/supabase';
import { formatRelativeDate } from '../lib/playerUtils';

export default function PointsTable({ standings, updatedAt, newsItems = [] }) {
  const syncedLabel = formatSyncTimestampIST(updatedAt);

  return (
    <div className="tab-section">
      <div className="section-header">
        <div>
          <h2>ISL 2026–27 Standings</h2>
          <p className="subtext">13 clubs • 24 matches per team</p>
        </div>
        {syncedLabel && (
          <span className="sync-chip">Updated {syncedLabel}</span>
        )}
      </div>

      {/* Zone Legend */}
      <div className="zone-legend">
        <span className="legend-item">
          <i className="dot semis" /> 1–2 Semi-Finals
        </span>
        <span className="legend-item">
          <i className="dot playoffs" /> 3–6 Playoffs
        </span>
        <span className="legend-item">
          <i className="dot relegation" /> 13 Relegation
        </span>
      </div>

      {/* Broadcast Table */}
      <div className="table-scroll">
        <table className="broadcast-table">
          <thead>
            <tr>
              <th className="sticky-pos">Pos</th>
              <th className="sticky-club">Club</th>
              <th>P</th>
              <th>W</th>
              <th>D</th>
              <th>L</th>
              <th>GF</th>
              <th>GA</th>
              <th>GD</th>
              <th className="pts-col">Pts</th>
              <th>GR</th>
              <th>Max</th>
              <th>Form</th>
            </tr>
          </thead>
          <tbody>
            {standings.map((row) => (
              <tr
                key={row.club_id}
                className={`zone-${row.zone}`}
                style={{ '--club-accent': row.primary_color }}
              >
                <td className="sticky-pos pos-cell">
                  <span className="accent-strip" />
                  <span className={`pos-num ${row.zone}`}>{row.pos}</span>
                </td>
                <td className="sticky-club club-cell">
                  <ClubLogo
                    clubId={row.club_id}
                    shortCode={row.short_code}
                    primaryColor={row.primary_color}
                    size={26}
                  />
                  <div className="club-meta">
                    <span className="club-short">{row.short_code}</span>
                    <span className="club-full">{row.club_name}</span>
                  </div>
                </td>
                <td>{row.played}</td>
                <td>{row.won}</td>
                <td>{row.drawn}</td>
                <td>{row.lost}</td>
                <td>{row.gf}</td>
                <td>{row.ga}</td>
                <td>
                  <span
                    className={`gd-badge ${
                      row.gd > 0 ? 'pos' : row.gd < 0 ? 'neg' : 'zero'
                    }`}
                  >
                    {formatSigned(row.gd)}
                  </span>
                </td>
                <td className="pts-col">
                  <span className="pts-pill">{row.pts}</span>
                </td>
                <td className="muted-num">{row.gr}</td>
                <td className="max-num">{row.maxPts}</td>
                <td>
                  <div className="form-badges">
                    {row.form.map((res, idx) => (
                      <span key={idx} className={`form-dot ${res}`}>
                        {res}
                      </span>
                    ))}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Subtle promotion note */}
      <p className="table-footnote">
        Note: Diamond Harbour FC earned promotion from the 2025–26 IFL but are not competing in ISL 2026–27.
      </p>

      {/* Latest ISL News Horizontal Carousel */}
      {Array.isArray(newsItems) && newsItems.length > 0 && (
        <section className="news-section" aria-label="Latest ISL News">
          <div className="news-header">
            <Newspaper size={16} />
            <h3>Latest ISL News</h3>
          </div>
          <div className="news-strip">
            {newsItems.slice(0, 5).map((item) => (
              <a
                key={item.id}
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                className="news-card"
              >
                <div className="news-card-meta">
                  <span className="news-source">{item.source}</span>
                  <span className="news-date">{formatRelativeDate(item.published_at)}</span>
                </div>
                <p className="news-title">{item.title}</p>
                <span className="news-link-hint">
                  Read article <ExternalLink size={11} />
                </span>
              </a>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
