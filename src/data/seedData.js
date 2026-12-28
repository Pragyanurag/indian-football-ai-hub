/**
 * Local fallback seed for ISL 2026-27 (mirrors Supabase seed).
 * Used when offline or before Supabase responds.
 * Jersey numbers are strictly 'TBC' wherever not verified.
 */
export const SEED_STANDINGS = [
  { club_id: 'bfc',   club_name: 'Bengaluru FC',            short_code: 'BFC',   primary_color: '#1d4ed8', secondary_color: '#ef4444', played: 9,  won: 6, drawn: 3, lost: 0, gf: 17, ga: 7,  total_games: 24, form: ['W','W','D','W','W'] },
  { club_id: 'mbsg',  club_name: 'Mohun Bagan Super Giant', short_code: 'MBSG',  primary_color: '#881337', secondary_color: '#15803d', played: 10, won: 6, drawn: 2, lost: 2, gf: 18, ga: 9,  total_games: 24, form: ['W','D','W','L','W'] },
  { club_id: 'neufc', club_name: 'NorthEast United FC',     short_code: 'NEUFC', primary_color: '#e11d48', secondary_color: '#111827', played: 10, won: 5, drawn: 3, lost: 2, gf: 19, ga: 11, total_games: 24, form: ['W','W','D','W','L'] },
  { club_id: 'cfc',   club_name: 'Chennaiyin FC',           short_code: 'CFC',   primary_color: '#0284c7', secondary_color: '#fbbf24', played: 10, won: 5, drawn: 3, lost: 2, gf: 15, ga: 10, total_games: 24, form: ['D','W','W','L','W'] },
  { club_id: 'fcg',   club_name: 'FC Goa',                  short_code: 'FCG',   primary_color: '#f97316', secondary_color: '#0f172a', played: 10, won: 5, drawn: 2, lost: 3, gf: 21, ga: 14, total_games: 24, form: ['W','L','W','W','D'] },
  { club_id: 'ebfc',  club_name: 'East Bengal FC',          short_code: 'EBFC',  primary_color: '#dc2626', secondary_color: '#facc15', played: 10, won: 4, drawn: 3, lost: 3, gf: 14, ga: 12, total_games: 24, form: ['W','D','L','W','D'] },
  { club_id: 'mcfc',  club_name: 'Mumbai City FC',          short_code: 'MCFC',  primary_color: '#0ea5e9', secondary_color: '#1e3a8a', played: 9,  won: 4, drawn: 2, lost: 3, gf: 13, ga: 11, total_games: 24, form: ['L','W','D','W','L'] },
  { club_id: 'pfc',   club_name: 'Punjab FC',               short_code: 'PFC',   primary_color: '#ea580c', secondary_color: '#1e293b', played: 10, won: 3, drawn: 4, lost: 3, gf: 13, ga: 13, total_games: 24, form: ['D','W','D','L','W'] },
  { club_id: 'ofc',   club_name: 'Odisha FC',               short_code: 'OFC',   primary_color: '#4c1d95', secondary_color: '#f59e0b', played: 10, won: 3, drawn: 3, lost: 4, gf: 12, ga: 14, total_games: 24, form: ['L','D','W','L','D'] },
  { club_id: 'kbfc',  club_name: 'Kerala Blasters FC',      short_code: 'KBFC',  primary_color: '#eab308', secondary_color: '#1d4ed8', played: 10, won: 3, drawn: 2, lost: 5, gf: 11, ga: 15, total_games: 24, form: ['L','L','W','D','L'] },
  { club_id: 'cbsc',  club_name: 'Churchill Brothers SC',   short_code: 'CBSC',  primary_color: '#be123c', secondary_color: '#f8fafc', played: 10, won: 2, drawn: 4, lost: 4, gf: 12, ga: 16, total_games: 24, form: ['D','L','D','W','L'] },
  { club_id: 'ik',    club_name: 'Inter Kashi',             short_code: 'IK',    primary_color: '#f59e0b', secondary_color: '#7f1d1d', played: 10, won: 2, drawn: 2, lost: 6, gf: 9,  ga: 19, total_games: 24, form: ['L','L','L','D','W'] },
  { club_id: 'scd',   club_name: 'Sporting Club Delhi',     short_code: 'SCD',   primary_color: '#16a34a', secondary_color: '#0f172a', played: 10, won: 1, drawn: 3, lost: 6, gf: 8,  ga: 21, total_games: 24, form: ['L','D','L','L','D'] },
];

export const SEED_FIXTURES = [
  { id: 'isl-2627-md10-01', matchday: 10, kickoff_iso: '2026-12-12T14:00:00Z', home_club_id: 'ik',    away_club_id: 'neufc', venue: 'Shree Shiv Chhatrapati Sports Complex, Pune', status: 'completed', home_score: 0, away_score: 4 },
  { id: 'isl-2627-md10-02', matchday: 10, kickoff_iso: '2026-12-19T14:00:00Z', home_club_id: 'bfc',   away_club_id: 'mbsg',  venue: 'Sree Kanteerava Stadium, Bengaluru',          status: 'completed', home_score: 2, away_score: 1 },
  { id: 'isl-2627-md10-03', matchday: 10, kickoff_iso: '2026-12-20T14:00:00Z', home_club_id: 'fcg',   away_club_id: 'ebfc',  venue: 'PJN Stadium, Fatorda',                        status: 'completed', home_score: 3, away_score: 2 },
  { id: 'isl-2627-md10-04', matchday: 10, kickoff_iso: '2026-12-21T14:00:00Z', home_club_id: 'cfc',   away_club_id: 'kbfc',  venue: 'Jawaharlal Nehru Stadium, Chennai',           status: 'completed', home_score: 2, away_score: 0 },
  { id: 'isl-2627-md10-05', matchday: 10, kickoff_iso: '2026-12-22T14:00:00Z', home_club_id: 'pfc',   away_club_id: 'scd',   venue: 'Jawaharlal Nehru Stadium, New Delhi',         status: 'completed', home_score: 2, away_score: 0 },
  { id: 'isl-2627-md11-01', matchday: 11, kickoff_iso: '2026-12-29T14:00:00Z', home_club_id: 'neufc', away_club_id: 'bfc',   venue: 'Indira Gandhi Athletic Stadium, Guwahati',    status: 'upcoming',  home_score: null, away_score: null },
  { id: 'isl-2627-md11-02', matchday: 11, kickoff_iso: '2026-12-30T14:00:00Z', home_club_id: 'mbsg',  away_club_id: 'ebfc',  venue: 'Vivekananda Yuba Bharati Krirangan, Kolkata', status: 'upcoming',  home_score: null, away_score: null },
  { id: 'isl-2627-md11-03', matchday: 11, kickoff_iso: '2026-12-31T14:00:00Z', home_club_id: 'mcfc',  away_club_id: 'fcg',   venue: 'Mumbai Football Arena, Mumbai',               status: 'upcoming',  home_score: null, away_score: null },
  { id: 'isl-2627-md11-04', matchday: 11, kickoff_iso: '2027-01-02T14:00:00Z', home_club_id: 'kbfc',  away_club_id: 'ofc',   venue: 'Jawaharlal Nehru Stadium, Kochi',             status: 'upcoming',  home_score: null, away_score: null },
  { id: 'isl-2627-md11-05', matchday: 11, kickoff_iso: '2027-01-03T14:00:00Z', home_club_id: 'cbsc',  away_club_id: 'cfc',   venue: 'Tilak Maidan Stadium, Vasco',                 status: 'upcoming',  home_score: null, away_score: null },
  { id: 'isl-2627-md11-06', matchday: 11, kickoff_iso: '2027-01-04T14:00:00Z', home_club_id: 'scd',   away_club_id: 'ik',    venue: 'Jawaharlal Nehru Stadium, New Delhi',         status: 'upcoming',  home_score: null, away_score: null },
];

export const SEED_PLAYERS = [
  { player_id: 'fcg-chiki',      club_id: 'fcg',   name: 'Chiki',                    position: 'FW', jersey_number: 'TBC', goals: 8, assists: 2, yellow_cards: 1, red_cards: 0, clean_sheets: 0, appearances: 10, is_gk: false },
  { player_id: 'bfc-borja',      club_id: 'bfc',   name: 'Borja Martínez',           position: 'MF', jersey_number: 'TBC', goals: 6, assists: 4, yellow_cards: 2, red_cards: 0, clean_sheets: 0, appearances: 9,  is_gk: false },
  { player_id: 'neufc-ajaraie',  club_id: 'neufc', name: 'Alaeddine Ajaraie',        position: 'FW', jersey_number: '14',  goals: 6, assists: 5, yellow_cards: 1, red_cards: 0, clean_sheets: 0, appearances: 10, is_gk: false },
  { player_id: 'cbsc-gutierrez', club_id: 'cbsc',  name: 'Sebastian Gutierrez',      position: 'FW', jersey_number: 'TBC', goals: 6, assists: 1, yellow_cards: 2, red_cards: 0, clean_sheets: 0, appearances: 10, is_gk: false },
  { player_id: 'fcg-borrego',    club_id: 'fcg',   name: 'Christian Borrego Isabel', position: 'FW', jersey_number: 'TBC', goals: 6, assists: 2, yellow_cards: 1, red_cards: 0, clean_sheets: 0, appearances: 9,  is_gk: false },
  { player_id: 'fcg-nemil',      club_id: 'fcg',   name: 'Muhammed Nemil V',         position: 'MF', jersey_number: 'TBC', goals: 5, assists: 4, yellow_cards: 0, red_cards: 0, clean_sheets: 0, appearances: 10, is_gk: false },
  { player_id: 'pfc-bouli',      club_id: 'pfc',   name: 'Raphael Messi Bouli',      position: 'FW', jersey_number: 'TBC', goals: 5, assists: 1, yellow_cards: 3, red_cards: 0, clean_sheets: 0, appearances: 10, is_gk: false },
  { player_id: 'cfc-irfan',      club_id: 'cfc',   name: 'Irfan Yadwad',             position: 'FW', jersey_number: 'TBC', goals: 5, assists: 2, yellow_cards: 1, red_cards: 0, clean_sheets: 0, appearances: 10, is_gk: false },
  { player_id: 'ebfc-ramirez',   club_id: 'ebfc',  name: 'Dani Ramirez',             position: 'MF', jersey_number: 'TBC', goals: 5, assists: 3, yellow_cards: 1, red_cards: 0, clean_sheets: 0, appearances: 10, is_gk: false },
  { player_id: 'neufc-moyano',   club_id: 'neufc', name: 'Antonio Moyano',           position: 'MF', jersey_number: 'TBC', goals: 3, assists: 4, yellow_cards: 2, red_cards: 0, clean_sheets: 0, appearances: 10, is_gk: false },
  { player_id: 'neufc-ethyan',   club_id: 'neufc', name: 'Ethyan González',          position: 'FW', jersey_number: 'TBC', goals: 4, assists: 2, yellow_cards: 0, red_cards: 0, clean_sheets: 0, appearances: 8,  is_gk: false },
  { player_id: 'mbsg-petratos',  club_id: 'mbsg',  name: 'Dimitri Petratos',         position: 'FW', jersey_number: '9',   goals: 4, assists: 5, yellow_cards: 1, red_cards: 0, clean_sheets: 0, appearances: 10, is_gk: false },
  { player_id: 'mbsg-liston',    club_id: 'mbsg',  name: 'Liston Colaco',            position: 'FW', jersey_number: '17',  goals: 3, assists: 4, yellow_cards: 1, red_cards: 0, clean_sheets: 0, appearances: 10, is_gk: false },
  { player_id: 'ik-pratik',      club_id: 'ik',    name: 'Pratik Chaudhari',         position: 'DF', jersey_number: 'TBC', goals: 0, assists: 0, yellow_cards: 3, red_cards: 1, clean_sheets: 0, appearances: 9,  is_gk: false },
  { player_id: 'bfc-gurpreet',   club_id: 'bfc',   name: 'Gurpreet Singh Sandhu',    position: 'GK', jersey_number: '1',   goals: 0, assists: 0, yellow_cards: 0, red_cards: 0, clean_sheets: 5, appearances: 9,  is_gk: true },
  { player_id: 'mbsg-vishal',    club_id: 'mbsg',  name: 'Vishal Kaith',             position: 'GK', jersey_number: '1',   goals: 0, assists: 0, yellow_cards: 1, red_cards: 0, clean_sheets: 4, appearances: 10, is_gk: true },
  { player_id: 'neufc-gurmeet',  club_id: 'neufc', name: 'Gurmeet Singh',            position: 'GK', jersey_number: 'TBC', goals: 0, assists: 0, yellow_cards: 0, red_cards: 0, clean_sheets: 4, appearances: 10, is_gk: true },
  { player_id: 'cfc-samik',      club_id: 'cfc',   name: 'Samik Mitra',              position: 'GK', jersey_number: 'TBC', goals: 0, assists: 0, yellow_cards: 1, red_cards: 0, clean_sheets: 3, appearances: 10, is_gk: true },
  { player_id: 'ebfc-gill',      club_id: 'ebfc',  name: 'Prabhsukhan Singh Gill',   position: 'GK', jersey_number: '13',  goals: 0, assists: 0, yellow_cards: 0, red_cards: 0, clean_sheets: 3, appearances: 10, is_gk: true },
  { player_id: 'fcg-tiwari',     club_id: 'fcg',   name: 'Hrithik Tiwari',           position: 'GK', jersey_number: 'TBC', goals: 0, assists: 0, yellow_cards: 1, red_cards: 0, clean_sheets: 2, appearances: 10, is_gk: true },
];

/**
 * Single-club squads for Predicted Lineups & Build Your Own XI Sandbox.
 * Unverified jersey numbers are strictly marked 'TBC' — never invented.
 */
export const CLUB_SQUADS = {
  neufc: {
    defaultFormation: '4-2-3-1',
    players: [
      { id: 'n1',  name: 'Gurmeet Singh',        pos: 'GK', number: 'TBC' },
      { id: 'n2',  name: 'Buanthanglun Samte',   pos: 'DF', number: 'TBC' },
      { id: 'n3',  name: 'Míchel Zabaco',        pos: 'DF', number: 'TBC' },
      { id: 'n4',  name: 'Asheer Akhtar',        pos: 'DF', number: 'TBC' },
      { id: 'n5',  name: 'Dinesh Singh',         pos: 'DF', number: 'TBC' },
      { id: 'n6',  name: 'Mohammed Ali Bemammer',pos: 'MF', number: 'TBC' },
      { id: 'n7',  name: 'Antonio Moyano',       pos: 'MF', number: 'TBC' },
      { id: 'n8',  name: 'Lalrinzuala Hauhnar',  pos: 'FW', number: 'TBC' },
      { id: 'n9',  name: 'Macarton Louis Nickson',pos: 'MF', number: 'TBC' },
      { id: 'n10', name: 'Alaeddine Ajaraie',    pos: 'FW', number: '14'  },
      { id: 'n11', name: 'Ethyan González',      pos: 'FW', number: 'TBC' },
      { id: 'n12', name: 'Robin Yadav',          pos: 'DF', number: 'TBC' },
      { id: 'n13', name: 'Thoi Singh',           pos: 'FW', number: 'TBC' },
      { id: 'n14', name: 'Dipesh Chauhan',       pos: 'GK', number: 'TBC' },
    ],
  },
  bfc: {
    defaultFormation: '4-3-3',
    players: [
      { id: 'b1',  name: 'Gurpreet Singh Sandhu', pos: 'GK', number: '1'   },
      { id: 'b2',  name: 'Naorem Roshan Singh',   pos: 'DF', number: '32'  },
      { id: 'b3',  name: 'Rahul Bheke',           pos: 'DF', number: '5'   },
      { id: 'b4',  name: 'Chinglensana Singh',    pos: 'DF', number: 'TBC' },
      { id: 'b5',  name: 'Nikhil Poojary',        pos: 'DF', number: 'TBC' },
      { id: 'b6',  name: 'Suresh Singh Wangjam',  pos: 'MF', number: '8'   },
      { id: 'b7',  name: 'Borja Martínez',        pos: 'MF', number: 'TBC' },
      { id: 'b8',  name: 'Alberto Noguera',       pos: 'MF', number: 'TBC' },
      { id: 'b9',  name: 'Ryan Williams',         pos: 'FW', number: 'TBC' },
      { id: 'b10', name: 'Sunil Chhetri',         pos: 'FW', number: '11'  },
      { id: 'b11', name: 'Vinith Venkatesh',      pos: 'FW', number: 'TBC' },
      { id: 'b12', name: 'Lalremtluanga Fanai',   pos: 'MF', number: 'TBC' },
      { id: 'b13', name: 'Lalthuammawia Ralte',   pos: 'GK', number: 'TBC' },
    ],
  },
  mbsg: {
    defaultFormation: '4-2-3-1',
    players: [
      { id: 'm1',  name: 'Vishal Kaith',          pos: 'GK', number: '1'   },
      { id: 'm2',  name: 'Subhasish Bose',        pos: 'DF', number: '15'  },
      { id: 'm3',  name: 'Alberto Rodríguez',     pos: 'DF', number: 'TBC' },
      { id: 'm4',  name: 'Tom Aldred',            pos: 'DF', number: 'TBC' },
      { id: 'm5',  name: 'Asish Rai',             pos: 'DF', number: 'TBC' },
      { id: 'm6',  name: 'Apuia Ralte',           pos: 'MF', number: 'TBC' },
      { id: 'm7',  name: 'Anirudh Thapa',         pos: 'MF', number: '7'   },
      { id: 'm8',  name: 'Liston Colaco',         pos: 'FW', number: '17'  },
      { id: 'm9',  name: 'Dimitri Petratos',      pos: 'FW', number: '9'   },
      { id: 'm10', name: 'Manvir Singh',          pos: 'FW', number: '11'  },
      { id: 'm11', name: 'Jason Cummings',        pos: 'FW', number: 'TBC' },
      { id: 'm12', name: 'Sahal Abdul Samad',     pos: 'MF', number: '18'  },
      { id: 'm13', name: 'Dheeraj Singh',         pos: 'GK', number: 'TBC' },
    ],
  },
  fcg: {
    defaultFormation: '4-2-3-1',
    players: [
      { id: 'g1',  name: 'Hrithik Tiwari',           pos: 'GK', number: 'TBC' },
      { id: 'g2',  name: 'Jay Gupta',                pos: 'DF', number: 'TBC' },
      { id: 'g3',  name: 'Odei Onaindia',            pos: 'DF', number: 'TBC' },
      { id: 'g4',  name: 'Sandesh Jhingan',          pos: 'DF', number: 'TBC' },
      { id: 'g5',  name: 'Boris Singh',              pos: 'DF', number: 'TBC' },
      { id: 'g6',  name: 'Carl McHugh',              pos: 'MF', number: 'TBC' },
      { id: 'g7',  name: 'Sahil Tavora',             pos: 'MF', number: 'TBC' },
      { id: 'g8',  name: 'Muhammed Nemil V',         pos: 'MF', number: 'TBC' },
      { id: 'g9',  name: 'Udanta Singh',             pos: 'FW', number: 'TBC' },
      { id: 'g10', name: 'Chiki',                    pos: 'FW', number: 'TBC' },
      { id: 'g11', name: 'Christian Borrego Isabel', pos: 'FW', number: 'TBC' },
      { id: 'g12', name: 'Brison Fernandes',         pos: 'FW', number: 'TBC' },
    ],
  },
  ebfc: {
    defaultFormation: '4-4-2',
    players: [
      { id: 'e1',  name: 'Prabhsukhan Singh Gill', pos: 'GK', number: '13'  },
      { id: 'e2',  name: 'Lalchungnunga',          pos: 'DF', number: 'TBC' },
      { id: 'e3',  name: 'Anwar Ali',              pos: 'DF', number: 'TBC' },
      { id: 'e4',  name: 'Hijazi Maher',           pos: 'DF', number: 'TBC' },
      { id: 'e5',  name: 'Mohammad Rakip',         pos: 'DF', number: 'TBC' },
      { id: 'e6',  name: 'Naorem Mahesh Singh',    pos: 'MF', number: 'TBC' },
      { id: 'e7',  name: 'Souvik Chakrabarti',     pos: 'MF', number: 'TBC' },
      { id: 'e8',  name: 'Dani Ramirez',           pos: 'MF', number: 'TBC' },
      { id: 'e9',  name: 'Nandhakumar Sekar',      pos: 'FW', number: 'TBC' },
      { id: 'e10', name: 'David Lalhlansanga',     pos: 'FW', number: 'TBC' },
      { id: 'e11', name: 'Dimitrios Diamantakos',  pos: 'FW', number: 'TBC' },
      { id: 'e12', name: 'Debjit Majumder',        pos: 'GK', number: 'TBC' },
    ],
  },
  cfc: {
    defaultFormation: '4-2-3-1',
    players: [
      { id: 'c1',  name: 'Samik Mitra',         pos: 'GK', number: 'TBC' },
      { id: 'c2',  name: 'Ankit Mukherjee',     pos: 'DF', number: 'TBC' },
      { id: 'c3',  name: 'Pritam Kotal',        pos: 'DF', number: 'TBC' },
      { id: 'c4',  name: 'Ryan Edwards',        pos: 'DF', number: 'TBC' },
      { id: 'c5',  name: 'Mandar Rao Dessai',   pos: 'DF', number: 'TBC' },
      { id: 'c6',  name: 'Lalrinliana Hnamte',  pos: 'MF', number: 'TBC' },
      { id: 'c7',  name: 'Connor Shields',      pos: 'MF', number: 'TBC' },
      { id: 'c8',  name: 'Farukh Choudhary',    pos: 'FW', number: 'TBC' },
      { id: 'c9',  name: 'Lukas Brambilla',     pos: 'MF', number: 'TBC' },
      { id: 'c10', name: 'Irfan Yadwad',        pos: 'FW', number: 'TBC' },
      { id: 'c11', name: 'Daniel Chima Chukwu', pos: 'FW', number: 'TBC' },
      { id: 'c12', name: 'Mohammad Nawaz',      pos: 'GK', number: 'TBC' },
    ],
  },
};

export function getClubSquad(clubId, clubName) {
  if (CLUB_SQUADS[clubId]) {
    return CLUB_SQUADS[clubId];
  }
  // Safe TBC placeholder squad so every single club can use the XI Builder
  return {
    defaultFormation: '4-2-3-1',
    isPlaceholder: true,
    players: [
      { id: `${clubId}-gk1`, name: `${clubName.split(' ')[0]} GK`,  pos: 'GK', number: 'TBC' },
      { id: `${clubId}-df1`, name: 'Left Back (TBC)',               pos: 'DF', number: 'TBC' },
      { id: `${clubId}-df2`, name: 'Centre Back L (TBC)',           pos: 'DF', number: 'TBC' },
      { id: `${clubId}-df3`, name: 'Centre Back R (TBC)',           pos: 'DF', number: 'TBC' },
      { id: `${clubId}-df4`, name: 'Right Back (TBC)',              pos: 'DF', number: 'TBC' },
      { id: `${clubId}-mf1`, name: 'Defensive Mid L (TBC)',         pos: 'MF', number: 'TBC' },
      { id: `${clubId}-mf2`, name: 'Defensive Mid R (TBC)',         pos: 'MF', number: 'TBC' },
      { id: `${clubId}-fw1`, name: 'Left Winger (TBC)',             pos: 'FW', number: 'TBC' },
      { id: `${clubId}-mf3`, name: 'Attacking Mid (TBC)',           pos: 'MF', number: 'TBC' },
      { id: `${clubId}-fw2`, name: 'Right Winger (TBC)',            pos: 'FW', number: 'TBC' },
      { id: `${clubId}-fw3`, name: 'Striker (TBC)',                 pos: 'FW', number: 'TBC' },
    ],
  };
}
