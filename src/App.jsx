import { useEffect, useMemo, useState } from 'react';
import {
  MessageSquareText,
  Table2,
  CalendarDays,
  Users,
  Vote,
  ChevronDown,
} from 'lucide-react';
import { LEAGUES } from './data/leagues';
import { SEED_STANDINGS, SEED_FIXTURES, SEED_PLAYERS } from './data/seedData';
import { computeStandings } from './lib/mathEngine';
import { supabase } from './lib/supabase';
import ChatAnalyzer from './components/ChatAnalyzer';
import PointsTable from './components/PointsTable';
import Fixtures from './components/Fixtures';
import LineupsStats from './components/LineupsStats';
import Predictions from './components/Predictions';
import FeedbackModal from './components/FeedbackModal';

const TABS = [
  { id: 'chat', label: 'AI Chat', icon: MessageSquareText },
  { id: 'table', label: 'Table', icon: Table2 },
  { id: 'fixtures', label: 'Fixtures', icon: CalendarDays },
  { id: 'lineups', label: 'XI & Stats', icon: Users },
  { id: 'predictions', label: 'Predict', icon: Vote },
];

export default function App() {
  const [leagueId, setLeagueId] = useState('isl');
  const [activeTab, setActiveTab] = useState('table');
  const [rawStandings, setRawStandings] = useState(SEED_STANDINGS);
  const [fixtures, setFixtures] = useState(SEED_FIXTURES);
  const [players, setPlayers] = useState(SEED_PLAYERS);
  const [cloudSquads, setCloudSquads] = useState({});
  const [newsItems, setNewsItems] = useState([]);
  const [updatedAt, setUpdatedAt] = useState(null);
  const [feedbackOpen, setFeedbackOpen] = useState(false);

  const selectedLeague = LEAGUES.find((l) => l.id === leagueId) || LEAGUES[0];

  // Fetch live cloud-synced rows (falls back cleanly to seed data)
  useEffect(() => {
    let active = true;
    async function loadCloudData() {
      if (!supabase || !selectedLeague.active) return;

      const [stRes, fxRes, plRes, sqRes, syncRes, newsRes] = await Promise.all([
        supabase
          .from('standings')
          .select('*')
          .eq('league_id', selectedLeague.id)
          .eq('season', selectedLeague.season),
        supabase
          .from('fixtures')
          .select('*')
          .eq('league_id', selectedLeague.id)
          .eq('season', selectedLeague.season)
          .gte('kickoff_iso', '2026-08-01T00:00:00Z')
          .lte('kickoff_iso', '2027-07-31T23:59:59Z')
          .order('kickoff_iso', { ascending: true }),
        supabase
          .from('player_stats')
          .select('*')
          .eq('league_id', selectedLeague.id)
          .eq('season', selectedLeague.season),
        supabase
          .from('club_squads')
          .select('*')
          .eq('league_id', selectedLeague.id)
          .eq('season', selectedLeague.season),
        supabase
          .from('sync_metadata')
          .select('last_synced_at')
          .eq('key', `${selectedLeague.id}-${selectedLeague.season}`)
          .maybeSingle(),
        supabase
          .from('news_items')
          .select('*')
          .eq('league_id', selectedLeague.id)
          .order('published_at', { ascending: false })
          .limit(5),
      ]);

      if (!active) return;
      if (!stRes.error && stRes.data?.length) {
        setRawStandings(stRes.data);
      }
      if (!syncRes.error && syncRes.data?.last_synced_at) {
        setUpdatedAt(syncRes.data.last_synced_at);
      } else if (!stRes.error && stRes.data?.length) {
        setUpdatedAt(stRes.data[0].updated_at || null);
      }
      if (!fxRes.error && fxRes.data?.length) {
        setFixtures(fxRes.data);
      }
      if (!plRes.error && plRes.data?.length) {
        setPlayers(plRes.data);
      }
      if (!sqRes.error && sqRes.data?.length) {
        const grouped = {};
        for (const row of sqRes.data) {
          if (!grouped[row.club_id]) grouped[row.club_id] = [];
          grouped[row.club_id].push(row);
        }
        setCloudSquads(grouped);
      }
      if (!newsRes.error && newsRes.data?.length) {
        setNewsItems(newsRes.data);
      }
    }
    loadCloudData();
    return () => {
      active = false;
    };
  }, [selectedLeague.id, selectedLeague.season, selectedLeague.active]);

  const standings = useMemo(
    () => computeStandings(rawStandings, selectedLeague.totalGames || 24),
    [rawStandings, selectedLeague.totalGames]
  );

  const clubMap = useMemo(() => {
    const map = {};
    for (const s of standings) map[s.club_id] = s;
    return map;
  }, [standings]);

  return (
    <div className="app-shell">
      {/* Top Broadcast Header */}
      <header className="top-header">
        <div className="header-inner">
          <div className="brand-wrap">
            <img
              src="/logo.svg"
              alt="Indian Football AI Hub"
              className="brand-logo"
              width={36}
              height={36}
            />
            <div className="brand-block">
              <span className="brand-wordmark">Indian Football AI Hub</span>
              <span className="brand-sub">ISL 2026–27 • Lineups • Live Stats</span>
            </div>
          </div>

          <div className="league-selector-wrap">
            <select
              value={leagueId}
              onChange={(e) => setLeagueId(e.target.value)}
              aria-label="Select football league"
            >
              {LEAGUES.map((lg) => (
                <option key={lg.id} value={lg.id}>
                  {lg.name} {lg.active ? '' : '(Soon)'}
                </option>
              ))}
            </select>
            <ChevronDown size={14} className="sel-caret" />
          </div>
        </div>

        {/* Desktop Tab Strip */}
        <nav className="desktop-nav" aria-label="Main navigation">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              className={`nav-pill ${activeTab === id ? 'active' : ''}`}
              onClick={() => setActiveTab(id)}
            >
              <Icon size={15} />
              <span>{label}</span>
            </button>
          ))}
        </nav>
      </header>

      {/* Main Content */}
      <main className="main-container">
        {!selectedLeague.active ? (
          <div className="empty-card coming-soon">
            <h2>{selectedLeague.name}</h2>
            <p>{selectedLeague.note}</p>
            <button
              type="button"
              className="accent-btn"
              onClick={() => setLeagueId('isl')}
            >
              Back to ISL 2026–27
            </button>
          </div>
        ) : (
          <>
            {activeTab === 'chat' && (
              <ChatAnalyzer standings={standings} players={players} />
            )}
            {activeTab === 'table' && (
              <PointsTable
                standings={standings}
                updatedAt={updatedAt}
                newsItems={newsItems}
              />
            )}
            {activeTab === 'fixtures' && (
              <Fixtures
                fixtures={fixtures}
                clubMap={clubMap}
                updatedAt={updatedAt}
              />
            )}
            {activeTab === 'lineups' && (
              <LineupsStats
                players={players}
                standings={standings}
                clubMap={clubMap}
                cloudSquads={cloudSquads}
              />
            )}
            {activeTab === 'predictions' && (
              <Predictions fixtures={fixtures} clubMap={clubMap} />
            )}
          </>
        )}
      </main>

      {/* Subtle Site Footer */}
      <footer className="site-footer">
        <span>Indian Football AI Hub • ISL 2026–27</span>
        <button
          type="button"
          className="footer-feedback-link"
          onClick={() => setFeedbackOpen(true)}
        >
          Feedback / Report a wrong player
        </button>
      </footer>

      <FeedbackModal open={feedbackOpen} onClose={() => setFeedbackOpen(false)} />

      {/* Mobile Bottom Navigation */}
      <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            className={`mob-nav-btn ${activeTab === id ? 'active' : ''}`}
            onClick={() => setActiveTab(id)}
          >
            <Icon size={19} />
            <span>{label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
