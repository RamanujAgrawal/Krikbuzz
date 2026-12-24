import type { BatterStat, BowlerStat, ExtraType, InningsScore } from '../types.js';

export interface NormalizedMatch {
  externalId: string;
  title: string;
  teamA: string;
  teamB: string;
  teamAShort: string;
  teamBShort: string;
  format: string;
  oversLimit: number;
  status: 'live' | 'completed' | 'upcoming';
  providerStatus: string;
  currentInnings: number;
  battingTeam: string;
  bowlingTeam: string;
  venue: string;
  inningsScores?: InningsScore[];
}

export interface NormalizedDelivery {
  externalEventId: string;
  innings: number;
  over: number;
  ballInOver: number;
  isLegal: boolean;
  batsman: string;
  nonStriker: string;
  bowler: string;
  runsOffBat: number;
  extras: number;
  extraType: ExtraType;
  isWicket: boolean;
  wicketType: string | null;
  dismissedPlayer: string | null;
  commentary?: string;
}

export interface ProviderCommentaryItem {
  externalId: string;
  innings?: number;
  overText?: string;
  text: string;
  timestamp?: string;
}

export interface NormalizedMatchDetail {
  match: NormalizedMatch;
  deliveries: NormalizedDelivery[];
  providerCommentary: ProviderCommentaryItem[];
  scorecard?: {
    innings: number;
    batters: BatterStat[];
    bowlers: BowlerStat[];
  };
}

export interface CricketProvider {
  readonly name: 'apish';
  isConfigured(): boolean;
  getRequestCount(): number;
  fetchMatches(): Promise<NormalizedMatch[]>;
  fetchMatchDetails(
    externalId: string,
    options?: { backfill?: boolean }
  ): Promise<NormalizedMatchDetail | null>;
}
