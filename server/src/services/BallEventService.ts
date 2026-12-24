import { getDb } from '../db.js';
import {
  computeMatchState,
  getLeaderboard,
  recordBall,
  updateBallCommentary,
  type NewBallInput,
} from '../matchEngine.js';
import { fallbackBallCommentary, generateBallCommentary } from '../aiService.js';
import { wsHub } from '../wsHub.js';
import type { BallEvent } from '../types.js';

export class BallEventService {
  /**
   * Shared delivery ingestion pipeline used by both the demo simulator
   * and real cricket provider ingestion.
   * Deduplicates by externalEventId when provided, assigns sequential seq,
   * broadcasts ball + scoreboard + leaderboard over WebSocket, and generates
   * AI commentary asynchronously without blocking the live feed.
   */
  async ingestBall(
    matchId: string,
    input: NewBallInput
  ): Promise<{ ball: BallEvent; overCompleted: number | null; deduplicated: boolean }> {
    const db = getDb();

    if (input.externalEventId) {
      const existing = await db.execute({
        sql: 'SELECT id FROM balls WHERE match_id = ? AND external_event_id = ?',
        args: [matchId, input.externalEventId],
      });
      if (existing.rows.length > 0) {
        return {
          ball: {
            type: 'ball',
            matchId,
            seq: 0,
            innings: input.innings,
            over: input.over,
            ballInOver: input.ballInOver,
            isLegal: input.isLegal,
            batsman: input.batsman,
            nonStriker: input.nonStriker,
            bowler: input.bowler,
            runsOffBat: input.runsOffBat,
            extras: input.extras,
            totalRuns: input.runsOffBat + input.extras,
            extraType: input.extraType,
            isWicket: input.isWicket,
            wicketType: input.wicketType,
            dismissedPlayer: input.dismissedPlayer,
            commentary: input.commentary || '',
            createdAt: new Date().toISOString(),
          },
          overCompleted: null,
          deduplicated: true,
        };
      }
    }

    const preliminary: BallEvent = {
      type: 'ball',
      matchId,
      seq: 0,
      innings: input.innings,
      over: input.over,
      ballInOver: input.ballInOver,
      isLegal: input.isLegal,
      batsman: input.batsman,
      nonStriker: input.nonStriker,
      bowler: input.bowler,
      runsOffBat: input.runsOffBat,
      extras: input.extras,
      totalRuns: input.runsOffBat + input.extras,
      extraType: input.extraType,
      isWicket: input.isWicket,
      wicketType: input.wicketType,
      dismissedPlayer: input.dismissedPlayer,
      commentary: input.commentary || '',
      createdAt: new Date().toISOString(),
    };
    if (!preliminary.commentary) {
      preliminary.commentary = fallbackBallCommentary(preliminary);
    }

    const { ball, overCompleted } = await recordBall(matchId, {
      ...input,
      commentary: preliminary.commentary,
    });

    await wsHub.broadcast(matchId, ball as unknown as Record<string, unknown>);

    // Non-blocking AI commentary generation (M6a)
    void generateBallCommentary(ball).then(async (aiText) => {
      if (aiText && aiText !== ball.commentary) {
        await updateBallCommentary(matchId, ball.seq, aiText);
        await wsHub.broadcast(matchId, {
          type: 'commentary',
          matchId,
          seq: ball.seq,
          commentary: aiText,
        });
      }
    });

    if (overCompleted !== null) {
      const leaderboard = await getLeaderboard(matchId);
      await wsHub.broadcast(matchId, {
        type: 'leaderboard',
        matchId,
        leaderboard,
      });
    }

    const updatedState = await computeMatchState(matchId);
    if (updatedState) {
      await wsHub.broadcast(matchId, {
        type: 'scoreboard',
        matchId,
        state: updatedState,
      });
    }

    return { ball, overCompleted, deduplicated: false };
  }
}

export const ballEventService = new BallEventService();
