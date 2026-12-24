import { getDb } from './db.js';
import {
  computeMatchState,
  getBallsForCycle,
  getLeaderboard,
  getMatchCycle,
  recordBall,
  updateBallCommentary,
} from './matchEngine.js';
import {
  fallbackBallCommentary,
  generateBallCommentary,
  generateInningsSummary,
} from './aiService.js';
import { wsHub } from './wsHub.js';
import type { BallEvent, ExtraType } from './types.js';

const TEAM_A_BATTERS = [
  'Rohit Sharma',
  'Yashasvi Jaiswal',
  'Virat Kohli',
  'Suryakumar Yadav',
  'Rishabh Pant',
  'Hardik Pandya',
  'Ravindra Jadeja',
  'Axar Patel',
  'Kuldeep Yadav',
  'Jasprit Bumrah',
  'Arshdeep Singh',
];

const TEAM_B_BATTERS = [
  'Travis Head',
  'Mitchell Marsh',
  'Glenn Maxwell',
  'Marcus Stoinis',
  'Tim David',
  'Matthew Wade',
  'Pat Cummins',
  'Mitchell Starc',
  'Adam Zampa',
  'Josh Hazlewood',
  'Nathan Ellis',
];

const TEAM_A_BOWLERS = ['Jasprit Bumrah', 'Arshdeep Singh', 'Hardik Pandya', 'Kuldeep Yadav', 'Axar Patel'];
const TEAM_B_BOWLERS = ['Mitchell Starc', 'Pat Cummins', 'Josh Hazlewood', 'Adam Zampa', 'Glenn Maxwell'];

let simulatorTimer: NodeJS.Timeout | null = null;
let isSimulating = false;
let simulatorPaused = false;
let simulatorIntervalMs = 2500;

export type ManualOutcome = '0' | '1' | '2' | '4' | '6' | 'W' | 'Wd' | 'Nb';

export function isSimulatorPaused(): boolean {
  return simulatorPaused;
}

export function setSimulatorPaused(paused: boolean): void {
  simulatorPaused = paused;
}

export function getSimulatorIntervalMs(): number {
  return simulatorIntervalMs;
}

function pickOutcome(forced?: ManualOutcome): {
  runsOffBat: number;
  extras: number;
  extraType: ExtraType;
  isLegal: boolean;
  isWicket: boolean;
  wicketType: string | null;
} {
  if (forced === '0') return { runsOffBat: 0, extras: 0, extraType: null, isLegal: true, isWicket: false, wicketType: null };
  if (forced === '1') return { runsOffBat: 1, extras: 0, extraType: null, isLegal: true, isWicket: false, wicketType: null };
  if (forced === '2') return { runsOffBat: 2, extras: 0, extraType: null, isLegal: true, isWicket: false, wicketType: null };
  if (forced === '4') return { runsOffBat: 4, extras: 0, extraType: null, isLegal: true, isWicket: false, wicketType: null };
  if (forced === '6') return { runsOffBat: 6, extras: 0, extraType: null, isLegal: true, isWicket: false, wicketType: null };
  if (forced === 'Wd') return { runsOffBat: 0, extras: 1, extraType: 'wide', isLegal: false, isWicket: false, wicketType: null };
  if (forced === 'Nb') return { runsOffBat: 1, extras: 1, extraType: 'noball', isLegal: false, isWicket: false, wicketType: null };
  if (forced === 'W') {
    const wicketTypes = ['caught', 'bowled', 'lbw'];
    return {
      runsOffBat: 0,
      extras: 0,
      extraType: null,
      isLegal: true,
      isWicket: true,
      wicketType: wicketTypes[Math.floor(Math.random() * wicketTypes.length)],
    };
  }
  const r = Math.random();
  if (r < 0.28) return { runsOffBat: 0, extras: 0, extraType: null, isLegal: true, isWicket: false, wicketType: null };
  if (r < 0.62) return { runsOffBat: 1, extras: 0, extraType: null, isLegal: true, isWicket: false, wicketType: null };
  if (r < 0.72) return { runsOffBat: 2, extras: 0, extraType: null, isLegal: true, isWicket: false, wicketType: null };
  if (r < 0.85) return { runsOffBat: 4, extras: 0, extraType: null, isLegal: true, isWicket: false, wicketType: null };
  if (r < 0.92) return { runsOffBat: 6, extras: 0, extraType: null, isLegal: true, isWicket: false, wicketType: null };
  if (r < 0.95) return { runsOffBat: 0, extras: 1, extraType: 'wide', isLegal: false, isWicket: false, wicketType: null };
  if (r < 0.97) return { runsOffBat: 1, extras: 1, extraType: 'noball', isLegal: false, isWicket: false, wicketType: null };
  const wicketTypes = ['caught', 'bowled', 'lbw'];
  return {
    runsOffBat: 0,
    extras: 0,
    extraType: null,
    isLegal: true,
    isWicket: true,
    wicketType: wicketTypes[Math.floor(Math.random() * wicketTypes.length)],
  };
}

export async function simulateNextBall(matchId: string, forcedOutcome?: ManualOutcome): Promise<BallEvent | null> {
  const db = getDb();
  let state = await computeMatchState(matchId);
  if (!state) return null;

  // If demo match completed, loop cleanly into a new cycle
  if (state.match.status === 'completed') {
    if (matchId === 'demo') {
      const nextCycle = (await getMatchCycle(matchId)) + 1;
      await db.execute({
        sql: `UPDATE matches
              SET status = 'live', current_innings = 1, cycle = ?, batting_team = team_a, bowling_team = team_b
              WHERE id = ?`,
        args: [nextCycle, matchId],
      });
      await db.execute({ sql: 'DELETE FROM innings_summaries WHERE match_id = ?', args: [matchId] });
      state = await computeMatchState(matchId);
      if (!state) return null;
    } else {
      return null;
    }
  }

  const { match, scoreboard } = state;
  const cycle = await getMatchCycle(matchId);
  const cycleBalls = await getBallsForCycle(matchId, cycle);
  const innBalls = cycleBalls.filter((b) => b.innings === match.currentInnings);

  const battingRoster = match.currentInnings === 1 ? TEAM_A_BATTERS : TEAM_B_BATTERS;
  const bowlingRoster = match.currentInnings === 1 ? TEAM_B_BOWLERS : TEAM_A_BOWLERS;

  // Determine current over & legal ball in over
  const over = Math.floor(scoreboard.legalBalls / 6) + 1;
  const ballInOver = (scoreboard.legalBalls % 6) + 1;

  // Determine striker and non-striker
  let striker = battingRoster[0];
  let nonStriker = battingRoster[1];
  if (innBalls.length > 0) {
    const outSet = new Set(
      innBalls.filter((b) => b.isWicket).map((b) => b.dismissedPlayer || b.batsman)
    );
    const active = battingRoster.filter((p) => !outSet.has(p));
    const prev = innBalls[innBalls.length - 1];
    striker = active.includes(prev.batsman) ? prev.batsman : active[0] || battingRoster[0];
    nonStriker = active.includes(prev.nonStriker) && prev.nonStriker !== striker
      ? prev.nonStriker
      : active.find((p) => p !== striker) || battingRoster[1];

    // Rotate strike on odd runs or end of over
    const prevOdd = (prev.runsOffBat + (prev.extraType === 'bye' || prev.extraType === 'legbye' ? prev.extras : 0)) % 2 === 1;
    const prevOverEnded = prev.isLegal && prev.ballInOver === 6;
    if (prevOdd !== prevOverEnded) {
      [striker, nonStriker] = [nonStriker, striker];
    }
  }

  const bowler = bowlingRoster[(over - 1) % bowlingRoster.length];
  const outcome = pickOutcome(forcedOutcome);

  const preliminaryBall: BallEvent = {
    type: 'ball',
    matchId,
    seq: 0,
    innings: match.currentInnings,
    over,
    ballInOver: outcome.isLegal ? ballInOver : Math.max(1, ballInOver - 1),
    isLegal: outcome.isLegal,
    batsman: striker,
    nonStriker,
    bowler,
    runsOffBat: outcome.runsOffBat,
    extras: outcome.extras,
    totalRuns: outcome.runsOffBat + outcome.extras,
    extraType: outcome.extraType,
    isWicket: outcome.isWicket,
    wicketType: outcome.wicketType,
    dismissedPlayer: outcome.isWicket ? striker : null,
    commentary: '',
    createdAt: new Date().toISOString(),
  };
  preliminaryBall.commentary = fallbackBallCommentary(preliminaryBall);

  const { ball, overCompleted } = await recordBall(matchId, {
    innings: preliminaryBall.innings,
    over: preliminaryBall.over,
    ballInOver: preliminaryBall.ballInOver,
    isLegal: preliminaryBall.isLegal,
    batsman: preliminaryBall.batsman,
    nonStriker: preliminaryBall.nonStriker,
    bowler: preliminaryBall.bowler,
    runsOffBat: preliminaryBall.runsOffBat,
    extras: preliminaryBall.extras,
    extraType: preliminaryBall.extraType,
    isWicket: preliminaryBall.isWicket,
    wicketType: preliminaryBall.wicketType,
    dismissedPlayer: preliminaryBall.dismissedPlayer,
    commentary: preliminaryBall.commentary,
  });

  // Broadcast immediately (< 1s) without blocking on LLM
  await wsHub.broadcast(matchId, ball as unknown as Record<string, unknown>);

  // Non-blocking AI commentary enrichment (M6a)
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

  // Check innings/match completion
  const updatedState = await computeMatchState(matchId);
  if (updatedState) {
    const inn = updatedState.scoreboard;
    const maxBalls = updatedState.match.oversLimit * 6;
    const targetChased = inn.innings === 2 && inn.target !== undefined && inn.runs >= inn.target;
    const inningsEnded = inn.legalBalls >= maxBalls || inn.wickets >= 10 || targetChased;

    if (inningsEnded) {
      const summary = await generateInningsSummary(matchId, inn.innings);
      await db.execute({
        sql: `INSERT OR REPLACE INTO innings_summaries (match_id, innings, summary, highlights_json, created_at)
              VALUES (?, ?, ?, ?, ?)`,
        args: [matchId, inn.innings, summary.summary, JSON.stringify(summary.highlights), summary.createdAt],
      });
      await wsHub.broadcast(matchId, {
        type: 'innings_summary',
        ...summary,
      });

      if (inn.innings === 1) {
        await db.execute({
          sql: `UPDATE matches SET current_innings = 2, batting_team = team_b, bowling_team = team_a WHERE id = ?`,
          args: [matchId],
        });
      } else {
        await db.execute({
          sql: `UPDATE matches SET status = 'completed' WHERE id = ?`,
          args: [matchId],
        });
      }
    }

    const finalState = await computeMatchState(matchId);
    if (finalState) {
      await wsHub.broadcast(matchId, {
        type: 'scoreboard',
        matchId,
        state: finalState,
      });
    }
  }

  return ball;
}

export function startDemoSimulator(intervalMs = 2500): void {
  if (simulatorTimer) return;
  const safeInterval = Math.min(Math.max(intervalMs, 500), 3000);
  simulatorIntervalMs = safeInterval;
  simulatorTimer = setInterval(async () => {
    if (isSimulating || simulatorPaused) return;
    isSimulating = true;
    try {
      await simulateNextBall('demo');
    } catch (err) {
      console.error('Simulator tick error:', err);
    } finally {
      isSimulating = false;
    }
  }, safeInterval);
}

export function stopDemoSimulator(): void {
  if (simulatorTimer) {
    clearInterval(simulatorTimer);
    simulatorTimer = null;
  }
}
