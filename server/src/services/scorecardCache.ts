import type { BatterStat, BowlerStat, InningsScore } from '../types.js';

interface CachedInningsScorecard {
  batters: BatterStat[];
  bowlers: BowlerStat[];
}

const cache = new Map<string, CachedInningsScorecard>();
const inningsSummaryCache = new Map<string, InningsScore[]>();

export function setScorecardCache(
  matchId: string,
  innings: number,
  data: CachedInningsScorecard
): void {
  cache.set(`${matchId}:${innings}`, data);
}

export function getScorecardCache(
  matchId: string,
  innings: number
): CachedInningsScorecard | undefined {
  return cache.get(`${matchId}:${innings}`);
}

export function setInningsSummaryCache(matchId: string, scores: InningsScore[]): void {
  if (scores.length > 0) {
    inningsSummaryCache.set(matchId, scores);
  }
}

export function getInningsSummaryCache(matchId: string): InningsScore[] | undefined {
  return inningsSummaryCache.get(matchId);
}
