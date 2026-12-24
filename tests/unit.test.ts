import { describe, expect, it } from 'vitest';
import {
  calculatePredictionPoints,
  calculateRunRate,
  formatOvers,
  getBucketForRuns,
} from '../server/src/matchEngine.js';
import { fallbackBallCommentary, moderateChatMessage } from '../server/src/aiService.js';
import type { BallEvent } from '../server/src/types.js';

describe('Match Engine Unit Tests', () => {
  it('formats overs using legal balls only', () => {
    expect(formatOvers(0)).toBe('0.0');
    expect(formatOvers(5)).toBe('0.5');
    expect(formatOvers(6)).toBe('1.0');
    expect(formatOvers(13)).toBe('2.1');
  });

  it('calculates run rate accurately', () => {
    expect(calculateRunRate(0, 0)).toBe(0);
    expect(calculateRunRate(12, 6)).toBe(12);
    expect(calculateRunRate(45, 30)).toBe(9);
  });

  it('maps over runs to prediction buckets and scores 10 / 3 / 0', () => {
    expect(getBucketForRuns(0)).toBe('0-5');
    expect(getBucketForRuns(5)).toBe('0-5');
    expect(getBucketForRuns(6)).toBe('6-10');
    expect(getBucketForRuns(10)).toBe('6-10');
    expect(getBucketForRuns(11)).toBe('11+');

    expect(calculatePredictionPoints('0-5', '0-5')).toBe(10);
    expect(calculatePredictionPoints('6-10', '0-5')).toBe(3);
    expect(calculatePredictionPoints('11+', '0-5')).toBe(0);
    expect(calculatePredictionPoints('6-10', '11+')).toBe(3);
  });

  it('generates grounded fallback ball commentary', () => {
    const ball: BallEvent = {
      type: 'ball',
      matchId: 'demo',
      seq: 1,
      innings: 1,
      over: 1,
      ballInOver: 1,
      isLegal: true,
      batsman: 'Virat Kohli',
      nonStriker: 'Rohit Sharma',
      bowler: 'Mitchell Starc',
      runsOffBat: 6,
      extras: 0,
      totalRuns: 6,
      extraType: null,
      isWicket: false,
      wicketType: null,
      dismissedPlayer: null,
      commentary: '',
      createdAt: new Date().toISOString(),
    };
    const text = fallbackBallCommentary(ball);
    expect(text).toContain('Virat Kohli');
    expect(text).toContain('Mitchell Starc');
    expect(text).toContain('SIX');
  });

  it('moderates abusive chat and allows normal banter', async () => {
    const ok = await moderateChatMessage('What a shot by Kohli!');
    expect(ok.allowed).toBe(true);

    const blocked = await moderateChatMessage('You are a fucking idiot');
    expect(blocked.allowed).toBe(false);
  });
});
