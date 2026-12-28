import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Users, Clock, MapPin } from 'lucide-react';
import ClubLogo from './ClubLogo';
import { formatKickoffIST, getAnonymousDeviceId, supabase } from '../lib/supabase';

const LOCAL_VOTES_KEY = 'ifah_my_votes_v1';

export default function Predictions({ fixtures, clubMap }) {
  const upcoming = useMemo(
    () => fixtures.filter((f) => f.status !== 'completed'),
    [fixtures]
  );

  const [totalsByFixture, setTotalsByFixture] = useState({});
  const [myVotes, setMyVotes] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(LOCAL_VOTES_KEY) || '{}');
    } catch {
      return {};
    }
  });
  const [scoreInputs, setScoreInputs] = useState({});
  const [submittingId, setSubmittingId] = useState(null);
  const [statusMsg, setStatusMsg] = useState('');

  useEffect(() => {
    let active = true;
    async function loadTotals() {
      if (!supabase) return;
      const { data, error } = await supabase
        .from('match_vote_totals')
        .select('fixture_id, home_votes, draw_votes, away_votes, total_votes');

      if (!error && Array.isArray(data) && active) {
        const map = {};
        for (const row of data) {
          map[row.fixture_id] = {
            home: row.home_votes || 0,
            draw: row.draw_votes || 0,
            away: row.away_votes || 0,
            total: row.total_votes || 0,
          };
        }
        setTotalsByFixture(map);
      }
    }
    loadTotals();
    return () => {
      active = false;
    };
  }, []);

  async function castVote(fixtureId, choice) {
    if (myVotes[fixtureId]) {
      setStatusMsg('You have already voted on this match from this device.');
      return;
    }

    setSubmittingId(fixtureId);
    setStatusMsg('');

    const scores = scoreInputs[fixtureId] || {};
    const predHome =
      scores.home !== '' && scores.home !== undefined ? Number(scores.home) : null;
    const predAway =
      scores.away !== '' && scores.away !== undefined ? Number(scores.away) : null;

    const deviceId = getAnonymousDeviceId();

    try {
      if (supabase) {
        const { error } = await supabase.from('match_votes').insert({
          fixture_id: fixtureId,
          device_id: deviceId,
          choice,
          pred_home_score: Number.isInteger(predHome) ? predHome : null,
          pred_away_score: Number.isInteger(predAway) ? predAway : null,
        });
        if (error && !String(error.message).includes('duplicate')) {
          throw error;
        }
      }

      const updatedMine = {
        ...myVotes,
        [fixtureId]: { choice, predHome, predAway },
      };
      setMyVotes(updatedMine);
      try {
        localStorage.setItem(LOCAL_VOTES_KEY, JSON.stringify(updatedMine));
      } catch {
        // ignore storage quota errors
      }

      // Immediately refresh counts from Supabase (or optimistically increment)
      setTotalsByFixture((prev) => {
        const curr = prev[fixtureId] || { home: 0, draw: 0, away: 0, total: 0 };
        return {
          ...prev,
          [fixtureId]: {
            ...curr,
            [choice]: curr[choice] + 1,
            total: curr.total + 1,
          },
        };
      });

      if (supabase) {
        const { data } = await supabase
          .from('match_vote_totals')
          .select('fixture_id, home_votes, draw_votes, away_votes, total_votes')
          .eq('fixture_id', fixtureId)
          .maybeSingle();

        if (data) {
          setTotalsByFixture((prev) => ({
            ...prev,
            [fixtureId]: {
              home: data.home_votes || 0,
              draw: data.draw_votes || 0,
              away: data.away_votes || 0,
              total: data.total_votes || 0,
            },
          }));
        }
      }
    } catch (err) {
      setStatusMsg(err?.message || 'Could not submit vote right now.');
    } finally {
      setSubmittingId(null);
    }
  }

  return (
    <div className="tab-section">
      <div className="section-header">
        <div>
          <h2>Community Predictions</h2>
          <p className="subtext">No login required • Live anonymous fan votes synced via Supabase</p>
        </div>
      </div>

      {statusMsg && <div className="info-banner">{statusMsg}</div>}

      <div className="predictions-grid">
        {upcoming.map((fx) => {
          const home = clubMap[fx.home_club_id] || {
            club_id: fx.home_club_id,
            short_code: fx.home_club_id.toUpperCase(),
            club_name: fx.home_club_id.toUpperCase(),
            primary_color: '#10b981',
          };
          const away = clubMap[fx.away_club_id] || {
            club_id: fx.away_club_id,
            short_code: fx.away_club_id.toUpperCase(),
            club_name: fx.away_club_id.toUpperCase(),
            primary_color: '#3b82f6',
          };
          const { date, time } = formatKickoffIST(fx.kickoff_iso);
          const myVote = myVotes[fx.id];
          const totals = totalsByFixture[fx.id] || { home: 0, draw: 0, away: 0, total: 0 };
          const hasVotes = totals.total > 0;
          const pctHome = hasVotes ? Math.round((totals.home / totals.total) * 100) : 0;
          const pctDraw = hasVotes ? Math.round((totals.draw / totals.total) * 100) : 0;
          const pctAway = hasVotes ? Math.max(0, 100 - pctHome - pctDraw) : 0;
          const scores = scoreInputs[fx.id] || { home: '', away: '' };

          return (
            <article key={fx.id} className="pred-card">
              <div className="fixture-top">
                <span className="fx-date">MD {fx.matchday} • {date}</span>
                <span className="fx-badge upcoming">
                  <Clock size={11} /> {time}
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
                <span className="vs-pill">VS</span>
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
                <MapPin size={12} /> <span>{fx.venue}</span>
              </div>

              {!myVote && (
                <div className="score-guess-row">
                  <span>Optional exact score:</span>
                  <input
                    type="number"
                    min="0"
                    max="20"
                    placeholder="H"
                    value={scores.home}
                    onChange={(e) =>
                      setScoreInputs((prev) => ({
                        ...prev,
                        [fx.id]: { ...scores, home: e.target.value },
                      }))
                    }
                  />
                  <span>–</span>
                  <input
                    type="number"
                    min="0"
                    max="20"
                    placeholder="A"
                    value={scores.away}
                    onChange={(e) =>
                      setScoreInputs((prev) => ({
                        ...prev,
                        [fx.id]: { ...scores, away: e.target.value },
                      }))
                    }
                  />
                </div>
              )}

              <div className="vote-buttons">
                <button
                  type="button"
                  disabled={Boolean(myVote) || submittingId === fx.id}
                  className={`vote-btn home ${myVote?.choice === 'home' ? 'picked' : ''}`}
                  onClick={() => castVote(fx.id, 'home')}
                >
                  {home.short_code} Win
                </button>
                <button
                  type="button"
                  disabled={Boolean(myVote) || submittingId === fx.id}
                  className={`vote-btn draw ${myVote?.choice === 'draw' ? 'picked' : ''}`}
                  onClick={() => castVote(fx.id, 'draw')}
                >
                  Draw
                </button>
                <button
                  type="button"
                  disabled={Boolean(myVote) || submittingId === fx.id}
                  className={`vote-btn away ${myVote?.choice === 'away' ? 'picked' : ''}`}
                  onClick={() => castVote(fx.id, 'away')}
                >
                  {away.short_code} Win
                </button>
              </div>

              {/* Live Community Vote Split Bar */}
              <div className="vote-results">
                {hasVotes ? (
                  <>
                    <div className="split-bar">
                      {pctHome > 0 && (
                        <div className="seg home" style={{ width: `${pctHome}%` }} />
                      )}
                      {pctDraw > 0 && (
                        <div className="seg draw" style={{ width: `${pctDraw}%` }} />
                      )}
                      {pctAway > 0 && (
                        <div className="seg away" style={{ width: `${pctAway}%` }} />
                      )}
                    </div>
                    <div className="split-labels">
                      <span>{pctHome}% Home</span>
                      <span>{pctDraw}% Draw</span>
                      <span>{pctAway}% Away</span>
                    </div>
                  </>
                ) : (
                  <div className="no-votes-yet">
                    Be the first fan to vote on this fixture!
                  </div>
                )}

                <div className="vote-meta-row">
                  <span className="vote-total">
                    <Users size={12} /> {totals.total} vote{totals.total === 1 ? '' : 's'}
                  </span>
                  {myVote && (
                    <span className="voted-pill">
                      <CheckCircle2 size={12} /> Voted{' '}
                      {myVote.choice === 'home'
                        ? home.short_code
                        : myVote.choice === 'away'
                        ? away.short_code
                        : 'Draw'}
                      {myVote.predHome != null && myVote.predAway != null
                        ? ` (${myVote.predHome}–${myVote.predAway})`
                        : ''}
                    </span>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
