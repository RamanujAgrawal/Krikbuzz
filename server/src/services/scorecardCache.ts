import type { BatterStat, BowlerStat } from '../types.js';

interface CachedInningsScorecard {
  batters: BatterStat[];
  bowlers: BowlerStat[];
}

const cache = new Map<string, CachedInningsScorecard>();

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
