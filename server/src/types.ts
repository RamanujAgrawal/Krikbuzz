export type Role = 'fan' | 'admin';

export interface User {
  id: string;
  email: string;
  name: string;
  role: Role;
}

export type MatchSource = 'simulator' | 'apish';

export interface Match {
  id: string;
  title: string;
  teamA: string;
  teamB: string;
  teamAShort: string;
  teamBShort: string;
  format: string;
  oversLimit: number;
  status: 'live' | 'completed' | 'upcoming';
  currentInnings: number;
  cycle?: number;
  battingTeam: string;
  bowlingTeam: string;
  venue: string;
  source: MatchSource;
  externalId: string | null;
  lastSyncedAt: string | null;
  lastProviderEventId: string | null;
  lastSeq: number;
  providerStatus: string | null;
}

export type ExtraType = 'wide' | 'noball' | 'bye' | 'legbye' | null;

export interface BallEvent {
  id?: number;
  type: 'ball';
  matchId: string;
  cycle?: number;
  seq: number;
  innings: number;
  over: number;
  ballInOver: number;
  isLegal: boolean;
  batsman: string;
  nonStriker: string;
  bowler: string;
  runsOffBat: number;
  extras: number;
  totalRuns: number;
  extraType: ExtraType;
  isWicket: boolean;
  wicketType: string | null;
  dismissedPlayer: string | null;
  commentary: string;
  createdAt: string;
}

export interface InningsScore {
  innings: number;
  battingTeam: string;
  bowlingTeam: string;
  runs: number;
  wickets: number;
  legalBalls: number;
  overs: string;
  runRate: number;
  target?: number;
}

export interface BatterStat {
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: number;
  isOut: boolean;
  dismissal?: string;
}

export interface BowlerStat {
  name: string;
  overs: string;
  legalBalls: number;
  runsConceded: number;
  wickets: number;
  economy: number;
}

export interface MatchState {
  match: Match;
  scoreboard: InningsScore;
  inningsList: InningsScore[];
  batters: BatterStat[];
  bowlers: BowlerStat[];
  nextOverToPredict: number;
  lastSeq: number;
}

export type PredictionBucket = '0-5' | '6-10' | '11+';

export interface PredictionRecord {
  id: number;
  matchId: string;
  userId: string;
  userName: string;
  innings: number;
  over: number;
  bucket: PredictionBucket;
  points: number | null;
  status: 'pending' | 'scored';
  createdAt: string;
}

export interface LeaderboardEntry {
  userId: string;
  name: string;
  points: number;
  predictionsCount: number;
  exactHits: number;
}

export interface ChatMessage {
  id: number;
  matchId: string;
  userId: string;
  userName: string;
  text: string;
  createdAt: string;
}

export interface InningsSummary {
  matchId: string;
  innings: number;
  summary: string;
  highlights: string[];
  createdAt: string;
}
