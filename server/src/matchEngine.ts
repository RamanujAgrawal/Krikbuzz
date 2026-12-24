import { getDb } from './db.js';
import { getInningsSummaryCache, getScorecardCache } from './services/scorecardCache.js';
import type {
  BallEvent,
  BatterStat,
  BowlerStat,
  ExtraType,
  InningsScore,
  LeaderboardEntry,
  Match,
  MatchState,
  PredictionBucket,
  PredictionRecord,
  User,
} from './types.js';

const BUCKETS: PredictionBucket[] = ['0-5', '6-10', '11+'];

export function getBucketForRuns(runs: number): PredictionBucket {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

export function calculatePredictionPoints(
  predicted: PredictionBucket,
  actual: PredictionBucket
): number {
  const pIdx = BUCKETS.indexOf(predicted);
  const aIdx = BUCKETS.indexOf(actual);
  if (pIdx === -1 || aIdx === -1) return 0;
  if (pIdx === aIdx) return 10;
  if (Math.abs(pIdx - aIdx) === 1) return 3;
  return 0;
}

export function formatOvers(legalBalls: number): string {
  return `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;
}

export function calculateRunRate(runs: number, legalBalls: number): number {
  if (legalBalls <= 0) return 0;
  return Number(((runs * 6) / legalBalls).toFixed(2));
}

function rowToMatch(row: Record<string, unknown>): Match {
  return {
    id: String(row.id),
    title: String(row.title),
    teamA: String(row.team_a),
    teamB: String(row.team_b),
    teamAShort: String(row.team_a_short),
    teamBShort: String(row.team_b_short),
    format: String(row.format),
    oversLimit: Number(row.overs_limit),
    status: row.status as Match['status'],
    currentInnings: Number(row.current_innings),
    cycle: Number(row.cycle || 1),
    battingTeam: String(row.batting_team),
    bowlingTeam: String(row.bowling_team),
    venue: String(row.venue),
    source: (row.source as Match['source']) || 'simulator',
    externalId: row.external_id ? String(row.external_id) : null,
    lastSyncedAt: row.last_synced_at ? String(row.last_synced_at) : null,
    lastProviderEventId: row.last_provider_event_id ? String(row.last_provider_event_id) : null,
    lastSeq: Number(row.last_seq || 0),
    providerStatus: row.provider_status ? String(row.provider_status) : null,
  };
}

function rowToBall(row: Record<string, unknown>): BallEvent {
  const runsOffBat = Number(row.runs_off_bat);
  const extras = Number(row.extras);
  return {
    id: Number(row.id),
    type: 'ball',
    matchId: String(row.match_id),
    cycle: Number(row.cycle || 1),
    seq: Number(row.seq),
    innings: Number(row.innings),
    over: Number(row.over_num),
    ballInOver: Number(row.ball_in_over),
    isLegal: Number(row.is_legal) === 1,
    batsman: String(row.batsman),
    nonStriker: String(row.non_striker),
    bowler: String(row.bowler),
    runsOffBat,
    extras,
    totalRuns: runsOffBat + extras,
    extraType: (row.extra_type as ExtraType) || null,
    isWicket: Number(row.is_wicket) === 1,
    wicketType: row.wicket_type ? String(row.wicket_type) : null,
    dismissedPlayer: row.dismissed_player ? String(row.dismissed_player) : null,
    commentary: String(row.commentary || ''),
    createdAt: String(row.created_at),
  };
}

export async function listMatches(): Promise<Match[]> {
  const db = getDb();
  const res = await db.execute('SELECT * FROM matches ORDER BY created_at ASC');
  return res.rows.map((r) => rowToMatch(r as unknown as Record<string, unknown>));
}

export async function getMatch(matchId: string): Promise<Match | null> {
  const db = getDb();
  const res = await db.execute({
    sql: 'SELECT * FROM matches WHERE id = ?',
    args: [matchId],
  });
  if (res.rows.length === 0) return null;
  return rowToMatch(res.rows[0] as unknown as Record<string, unknown>);
}

export async function getMatchCycle(matchId: string): Promise<number> {
  const db = getDb();
  const res = await db.execute({ sql: 'SELECT cycle FROM matches WHERE id = ?', args: [matchId] });
  return res.rows.length > 0 ? Number(res.rows[0].cycle || 1) : 1;
}

export async function getBallsForCycle(matchId: string, cycle: number): Promise<BallEvent[]> {
  const db = getDb();
  const res = await db.execute({
    sql: 'SELECT * FROM balls WHERE match_id = ? AND cycle = ? ORDER BY seq ASC',
    args: [matchId, cycle],
  });
  return res.rows.map((r) => rowToBall(r as unknown as Record<string, unknown>));
}

export async function getBallsSince(matchId: string, sinceSeq = 0): Promise<BallEvent[]> {
  const db = getDb();
  const res = await db.execute({
    sql: 'SELECT * FROM balls WHERE match_id = ? AND seq > ? ORDER BY seq ASC',
    args: [matchId, sinceSeq],
  });
  return res.rows.map((r) => rowToBall(r as unknown as Record<string, unknown>));
}

export async function updateBallCommentary(
  matchId: string,
  seq: number,
  commentary: string
): Promise<void> {
  const db = getDb();
  await db.execute({
    sql: 'UPDATE balls SET commentary = ? WHERE match_id = ? AND seq = ?',
    args: [commentary, matchId, seq],
  });
}

export async function computeMatchState(matchId: string): Promise<MatchState | null> {
  const match = await getMatch(matchId);
  if (!match) return null;

  const cycle = await getMatchCycle(matchId);
  const allBalls = await getBallsSince(matchId, 0);
  const lastSeq = allBalls.length > 0 ? allBalls[allBalls.length - 1].seq : 0;
  const balls = allBalls.filter((_, idx) => true); // fallback if cycle matches
  const cycleBalls = await getBallsForCycle(matchId, cycle);

  // Group balls by innings
  const inningsMap = new Map<number, BallEvent[]>();
  for (const b of cycleBalls) {
    const arr = inningsMap.get(b.innings) || [];
    arr.push(b);
    inningsMap.set(b.innings, arr);
  }

  let inningsList: InningsScore[] = [];
  const inningsNumbers = Array.from(inningsMap.keys()).sort((a, b) => a - b);
  if (!inningsNumbers.includes(match.currentInnings)) {
    inningsNumbers.push(match.currentInnings);
    inningsNumbers.sort((a, b) => a - b);
  }

  let firstInningsRuns: number | undefined;
  for (const inn of inningsNumbers) {
    const innBalls = inningsMap.get(inn) || [];
    let runs = 0;
    let wickets = 0;
    let legalBalls = 0;
    for (const b of innBalls) {
      runs += b.totalRuns;
      if (b.isWicket) wickets += 1;
      if (b.isLegal) legalBalls += 1;
    }
    const battingTeam = inn === 1 ? match.teamA : match.teamB;
    const bowlingTeam = inn === 1 ? match.teamB : match.teamA;
    if (inn === 1) firstInningsRuns = runs;
    inningsList.push({
      innings: inn,
      battingTeam,
      bowlingTeam,
      runs,
      wickets,
      legalBalls,
      overs: formatOvers(legalBalls),
      runRate: calculateRunRate(runs, legalBalls),
      target: inn === 2 && firstInningsRuns !== undefined ? firstInningsRuns + 1 : undefined,
    });
  }

  // For API.SH matches, prefer the authoritative innings scores from /matches & /scorecard
  // because /commentary only returns the latest 20 deliveries.
  const cachedSummary = getInningsSummaryCache(matchId);
  if (match.source === 'apish' && cachedSummary && cachedSummary.length > 0) {
    inningsList = cachedSummary;
  }

  const currentScoreboard =
    inningsList.find((i) => i.innings === match.currentInnings) ||
    inningsList[inningsList.length - 1] ||
    inningsList[0];

  // Compute batters & bowlers for current innings
  const currentBalls = inningsMap.get(match.currentInnings) || [];
  const batterMap = new Map<string, BatterStat>();
  const bowlerMap = new Map<string, BowlerStat>();

  for (const b of currentBalls) {
    // Batter
    let bat = batterMap.get(b.batsman);
    if (!bat) {
      bat = {
        name: b.batsman,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        strikeRate: 0,
        isOut: false,
      };
      batterMap.set(b.batsman, bat);
    }
    bat.runs += b.runsOffBat;
    if (b.extraType !== 'wide') {
      bat.balls += 1;
    }
    if (b.runsOffBat === 4) bat.fours += 1;
    if (b.runsOffBat === 6) bat.sixes += 1;
    bat.strikeRate = bat.balls > 0 ? Number(((bat.runs * 100) / bat.balls).toFixed(1)) : 0;

    if (b.nonStriker && b.nonStriker !== 'Partner' && !batterMap.has(b.nonStriker)) {
      batterMap.set(b.nonStriker, {
        name: b.nonStriker,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        strikeRate: 0,
        isOut: false,
      });
    }

    if (b.isWicket) {
      const outName = b.dismissedPlayer || b.batsman;
      const outBat = batterMap.get(outName);
      if (outBat) {
        outBat.isOut = true;
        outBat.dismissal = `${b.wicketType || 'out'} b ${b.bowler}`;
      }
    }

    // Bowler
    let bowl = bowlerMap.get(b.bowler);
    if (!bowl) {
      bowl = {
        name: b.bowler,
        overs: '0.0',
        legalBalls: 0,
        runsConceded: 0,
        wickets: 0,
        economy: 0,
      };
      bowlerMap.set(b.bowler, bowl);
    }
    if (b.isLegal) bowl.legalBalls += 1;
    if (b.extraType !== 'bye' && b.extraType !== 'legbye') {
      bowl.runsConceded += b.totalRuns;
    }
    if (b.isWicket && b.wicketType !== 'run out') {
      bowl.wickets += 1;
    }
    bowl.overs = formatOvers(bowl.legalBalls);
    bowl.economy =
      bowl.legalBalls > 0 ? Number(((bowl.runsConceded * 6) / bowl.legalBalls).toFixed(2)) : 0;
  }

  // Determine next over that hasn't started yet in current innings
  const maxStartedOver = currentBalls.reduce((max, b) => Math.max(max, b.over), 0);
  const ballsInMaxOver = currentBalls.filter((b) => b.over === maxStartedOver && b.isLegal).length;
  const nextOverToPredict =
    maxStartedOver === 0 ? 1 : ballsInMaxOver >= 6 ? maxStartedOver + 1 : maxStartedOver + 1;

  const cachedScorecard = getScorecardCache(matchId, match.currentInnings);
  const finalBatters =
    cachedScorecard && cachedScorecard.batters.length > 0
      ? cachedScorecard.batters
      : Array.from(batterMap.values());
  const finalBowlers =
    cachedScorecard && cachedScorecard.bowlers.length > 0
      ? cachedScorecard.bowlers
      : Array.from(bowlerMap.values());

  return {
    match,
    scoreboard: currentScoreboard,
    inningsList,
    batters: finalBatters,
    bowlers: finalBowlers,
    nextOverToPredict,
    lastSeq,
  };
}

export interface NewBallInput {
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
  externalEventId?: string | null;
}

export async function recordBall(
  matchId: string,
  input: NewBallInput
): Promise<{ ball: BallEvent; overCompleted: number | null }> {
  const db = getDb();
  const now = new Date().toISOString();

  const cycle = await getMatchCycle(matchId);

  const maxRes = await db.execute({
    sql: 'SELECT COALESCE(MAX(seq), 0) AS max_seq FROM balls WHERE match_id = ?',
    args: [matchId],
  });
  const nextSeq = Number(maxRes.rows[0].max_seq) + 1;

  const insertRes = await db.execute({
    sql: `INSERT INTO balls (
      match_id, cycle, seq, external_event_id, innings, over_num, ball_in_over, is_legal,
      batsman, non_striker, bowler, runs_off_bat, extras, extra_type,
      is_wicket, wicket_type, dismissed_player, commentary, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      matchId,
      cycle,
      nextSeq,
      input.externalEventId || null,
      input.innings,
      input.over,
      input.ballInOver,
      input.isLegal ? 1 : 0,
      input.batsman,
      input.nonStriker,
      input.bowler,
      input.runsOffBat,
      input.extras,
      input.extraType,
      input.isWicket ? 1 : 0,
      input.wicketType,
      input.dismissedPlayer,
      input.commentary || '',
      now,
    ],
  });

  const ball: BallEvent = {
    id: Number(insertRes.lastInsertRowid),
    type: 'ball',
    matchId,
    cycle,
    seq: nextSeq,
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
    createdAt: now,
  };

  await db.execute({
    sql: `UPDATE matches
          SET last_seq = ?,
              last_provider_event_id = COALESCE(?, last_provider_event_id)
          WHERE id = ?`,
    args: [nextSeq, input.externalEventId || null, matchId],
  });

  // Check if this over is now complete (6 legal balls in this over)
  let overCompleted: number | null = null;
  if (input.isLegal && input.ballInOver === 6) {
    overCompleted = input.over;
    await scorePredictionsForOver(matchId, input.innings, input.over);
  }

  return { ball, overCompleted };
}

export async function scorePredictionsForOver(
  matchId: string,
  innings: number,
  over: number
): Promise<void> {
  const db = getDb();
  const cycle = await getMatchCycle(matchId);
  const sumRes = await db.execute({
    sql: `SELECT COALESCE(SUM(runs_off_bat + extras), 0) AS total_runs
          FROM balls WHERE match_id = ? AND cycle = ? AND innings = ? AND over_num = ?`,
    args: [matchId, cycle, innings, over],
  });
  const totalRuns = Number(sumRes.rows[0].total_runs);
  const actualBucket = getBucketForRuns(totalRuns);

  const predRes = await db.execute({
    sql: `SELECT id, bucket FROM predictions
          WHERE match_id = ? AND innings = ? AND over_num = ? AND status = 'pending'`,
    args: [matchId, innings, over],
  });

  for (const row of predRes.rows) {
    const predicted = String(row.bucket) as PredictionBucket;
    const pts = calculatePredictionPoints(predicted, actualBucket);
    await db.execute({
      sql: `UPDATE predictions SET points = ?, status = 'scored' WHERE id = ?`,
      args: [pts, Number(row.id)],
    });
  }
}

export async function submitPrediction(
  matchId: string,
  user: User,
  innings: number,
  over: number,
  bucket: PredictionBucket
): Promise<{ ok: true; prediction: PredictionRecord } | { ok: false; status: number; error: string }> {
  if (!BUCKETS.includes(bucket)) {
    return { ok: false, status: 400, error: 'Invalid bucket. Must be 0-5, 6-10, or 11+.' };
  }
  if (!Number.isInteger(innings) || innings < 1 || !Number.isInteger(over) || over < 1) {
    return { ok: false, status: 400, error: 'Invalid innings or over number.' };
  }

  const match = await getMatch(matchId);
  if (!match) {
    return { ok: false, status: 404, error: 'Match not found' };
  }

  const db = getDb();

  // Lock check: if any ball has been bowled in this innings for >= over, or currentInnings > innings
  if (match.currentInnings > innings) {
    return { ok: false, status: 409, error: 'Innings has already finished; predictions are locked.' };
  }

  const cycle = await getMatchCycle(matchId);
  const startedRes = await db.execute({
    sql: 'SELECT COUNT(*) AS cnt FROM balls WHERE match_id = ? AND cycle = ? AND innings = ? AND over_num >= ?',
    args: [matchId, cycle, innings, over],
  });
  if (Number(startedRes.rows[0].cnt) > 0) {
    return { ok: false, status: 409, error: `Over ${over} has already started; predictions are locked.` };
  }

  // One prediction per fan per over
  const existingRes = await db.execute({
    sql: 'SELECT id FROM predictions WHERE match_id = ? AND user_id = ? AND innings = ? AND over_num = ?',
    args: [matchId, user.id, innings, over],
  });
  if (existingRes.rows.length > 0) {
    return { ok: false, status: 409, error: `You already predicted for innings ${innings}, over ${over}.` };
  }

  const now = new Date().toISOString();
  const ins = await db.execute({
    sql: `INSERT INTO predictions (match_id, user_id, user_name, innings, over_num, bucket, status, created_at)
          VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)`,
    args: [matchId, user.id, user.name, innings, over, bucket, now],
  });

  return {
    ok: true,
    prediction: {
      id: Number(ins.lastInsertRowid),
      matchId,
      userId: user.id,
      userName: user.name,
      innings,
      over,
      bucket,
      points: null,
      status: 'pending',
      createdAt: now,
    },
  };
}

export async function getUserPredictions(matchId: string, userId: string): Promise<PredictionRecord[]> {
  const db = getDb();
  const res = await db.execute({
    sql: 'SELECT * FROM predictions WHERE match_id = ? AND user_id = ? ORDER BY innings DESC, over_num DESC',
    args: [matchId, userId],
  });
  return res.rows.map((r) => ({
    id: Number(r.id),
    matchId: String(r.match_id),
    userId: String(r.user_id),
    userName: String(r.user_name),
    innings: Number(r.innings),
    over: Number(r.over_num),
    bucket: String(r.bucket) as PredictionBucket,
    points: r.points === null ? null : Number(r.points),
    status: String(r.status) as 'pending' | 'scored',
    createdAt: String(r.created_at),
  }));
}

export async function getLeaderboard(matchId: string): Promise<LeaderboardEntry[]> {
  const db = getDb();
  const res = await db.execute({
    sql: `SELECT
            user_id,
            MAX(user_name) AS name,
            COALESCE(SUM(COALESCE(points, 0)), 0) AS points,
            COUNT(*) AS predictions_count,
            SUM(CASE WHEN points = 10 THEN 1 ELSE 0 END) AS exact_hits
          FROM predictions
          WHERE match_id = ?
          GROUP BY user_id
          ORDER BY points DESC, exact_hits DESC, predictions_count ASC`,
    args: [matchId],
  });

  return res.rows.map((r) => ({
    userId: String(r.user_id),
    name: String(r.name),
    points: Number(r.points),
    predictionsCount: Number(r.predictions_count),
    exactHits: Number(r.exact_hits),
  }));
}
