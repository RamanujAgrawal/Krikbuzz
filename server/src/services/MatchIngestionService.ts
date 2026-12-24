import { getDb } from '../db.js';
import type {
  CricketProvider,
  NormalizedMatch,
  ProviderCommentaryItem,
} from '../providers/CricketProvider.js';
import { ApiShCricbuzzProvider } from '../providers/ApiShCricbuzzProvider.js';
import { computeMatchState } from '../matchEngine.js';
import { wsHub } from '../wsHub.js';
import { ballEventService } from './BallEventService.js';
import { setInningsSummaryCache, setScorecardCache } from './scorecardCache.js';

export interface ProviderSyncStatus {
  provider: 'apish';
  configured: boolean;
  status: 'unconfigured' | 'idle' | 'syncing' | 'ok' | 'error';
  lastSyncedAt: string | null;
  lastError: string | null;
  matchesSynced: number;
  ballsIngested: number;
  requestsUsed: number;
  intervalMs: number;
}

export class MatchIngestionService {
  private provider: CricketProvider;
  private pollTimer: NodeJS.Timeout | null = null;
  private syncing = false;
  private providerCommentaryMap = new Map<string, ProviderCommentaryItem[]>();
  private status: ProviderSyncStatus = {
    provider: 'apish',
    configured: false,
    status: 'unconfigured',
    lastSyncedAt: null,
    lastError: null,
    matchesSynced: 0,
    ballsIngested: 0,
    requestsUsed: 0,
    intervalMs: 30000,
  };

  constructor(provider: CricketProvider = new ApiShCricbuzzProvider()) {
    this.provider = provider;
    this.status.configured = this.provider.isConfigured();
    this.status.status = this.status.configured ? 'idle' : 'unconfigured';
  }

  setProviderForTest(provider: CricketProvider): void {
    this.provider = provider;
    this.status.configured = provider.isConfigured();
    this.status.status = this.status.configured ? 'idle' : 'unconfigured';
  }

  getStatus(): ProviderSyncStatus {
    this.status.configured = this.provider.isConfigured();
    this.status.requestsUsed = this.provider.getRequestCount();
    if (!this.status.configured) {
      this.status.status = 'unconfigured';
    }
    return { ...this.status };
  }

  getProviderCommentary(matchId: string): ProviderCommentaryItem[] {
    return this.providerCommentaryMap.get(matchId) || [];
  }

  private async upsertMatch(m: NormalizedMatch): Promise<string> {
    const db = getDb();
    const internalId = `apish-${m.externalId}`;
    const now = new Date().toISOString();

    const existing = await db.execute({
      sql: 'SELECT id FROM matches WHERE id = ?',
      args: [internalId],
    });

    if (existing.rows.length === 0) {
      await db.execute({
        sql: `INSERT INTO matches (
          id, title, team_a, team_b, team_a_short, team_b_short,
          format, overs_limit, status, current_innings, cycle,
          batting_team, bowling_team, venue, source, external_id,
          last_synced_at, provider_status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, 'apish', ?, ?, ?, ?)`,
        args: [
          internalId,
          m.title,
          m.teamA,
          m.teamB,
          m.teamAShort,
          m.teamBShort,
          m.format,
          m.oversLimit,
          m.status,
          m.currentInnings,
          m.battingTeam,
          m.bowlingTeam,
          m.venue,
          m.externalId,
          now,
          m.providerStatus,
          now,
        ],
      });
    } else {
      await db.execute({
        sql: `UPDATE matches
              SET title = ?, status = ?, current_innings = ?,
                  batting_team = ?, bowling_team = ?, venue = ?,
                  last_synced_at = ?, provider_status = ?
              WHERE id = ?`,
        args: [
          m.title,
          m.status,
          m.currentInnings,
          m.battingTeam,
          m.bowlingTeam,
          m.venue,
          now,
          m.providerStatus,
          internalId,
        ],
      });
    }

    return internalId;
  }

  async syncOnce(): Promise<ProviderSyncStatus> {
    if (!this.provider.isConfigured()) {
      this.status.configured = false;
      this.status.status = 'unconfigured';
      return this.getStatus();
    }

    if (this.syncing) return this.getStatus();
    this.syncing = true;
    this.status.status = 'syncing';
    this.status.configured = true;

    try {
      const matches = await this.provider.fetchMatches();
      let newBallsCount = 0;

      // Track up to 10 completed matches to fetch & store details for once
      let completedDetailsFetched = 0;
      const db = getDb();

      for (const m of matches) {
        const internalId = await this.upsertMatch(m);
        if (m.inningsScores && m.inningsScores.length > 0) {
          setInningsSummaryCache(internalId, m.inningsScores);
        }

        let shouldFetchDetails = m.status === 'live';
        if (m.status === 'completed' && completedDetailsFetched < 10) {
          completedDetailsFetched++;
          const ballCheck = await db.execute({
            sql: 'SELECT COUNT(*) AS cnt FROM balls WHERE match_id = ?',
            args: [internalId],
          });
          if (Number(ballCheck.rows[0].cnt) === 0) {
            shouldFetchDetails = true;
          }
        }

        if (shouldFetchDetails) {
          try {
            let needsBackfill = false;
            if (m.status === 'live') {
              const ov1Check = await db.execute({
                sql: 'SELECT COUNT(*) AS cnt FROM balls WHERE match_id = ? AND over_num = 1',
                args: [internalId],
              });
              needsBackfill = Number(ov1Check.rows[0].cnt) === 0;
            }
            const detail = await this.provider.fetchMatchDetails(m.externalId, {
              backfill: needsBackfill,
            });
            if (detail) {
              await this.upsertMatch(detail.match);
              if (detail.match.inningsScores && detail.match.inningsScores.length > 0) {
                setInningsSummaryCache(internalId, detail.match.inningsScores);
              }
              if (detail.scorecard) {
                setScorecardCache(internalId, detail.scorecard.innings, {
                  batters: detail.scorecard.batters,
                  bowlers: detail.scorecard.bowlers,
                });
              }
              if (detail.providerCommentary.length > 0) {
                this.providerCommentaryMap.set(internalId, detail.providerCommentary);
              }
              for (const d of detail.deliveries) {
                const res = await ballEventService.ingestBall(internalId, {
                  innings: d.innings,
                  over: d.over,
                  ballInOver: d.ballInOver,
                  isLegal: d.isLegal,
                  batsman: d.batsman,
                  nonStriker: d.nonStriker,
                  bowler: d.bowler,
                  runsOffBat: d.runsOffBat,
                  extras: d.extras,
                  extraType: d.extraType,
                  isWicket: d.isWicket,
                  wicketType: d.wicketType,
                  dismissedPlayer: d.dismissedPlayer,
                  commentary: d.commentary,
                  externalEventId: d.externalEventId,
                });
                if (!res.deduplicated) {
                  newBallsCount++;
                }
              }
              if (m.status === 'live') {
                const updatedState = await computeMatchState(internalId);
                if (updatedState) {
                  await wsHub.broadcast(internalId, {
                    type: 'scoreboard',
                    matchId: internalId,
                    state: updatedState,
                  });
                }
              }
            }
          } catch (detailErr) {
            console.warn(`Detail sync error for ${m.externalId}:`, (detailErr as Error).message);
          }
        }
      }

      this.status.status = 'ok';
      this.status.lastSyncedAt = new Date().toISOString();
      this.status.lastError = null;
      this.status.matchesSynced = matches.length;
      this.status.ballsIngested += newBallsCount;
      this.status.requestsUsed = this.provider.getRequestCount();
    } catch (err) {
      this.status.status = 'error';
      this.status.lastError = (err as Error).message || 'API.SH sync failed';
      this.status.requestsUsed = this.provider.getRequestCount();
    } finally {
      this.syncing = false;
    }

    return this.getStatus();
  }

  startPolling(intervalMs = 30000): void {
    if (this.pollTimer) return;
    const safeMs = Math.max(10000, intervalMs);
    this.status.intervalMs = safeMs;

    if (this.provider.isConfigured()) {
      void this.syncOnce();
    }

    this.pollTimer = setInterval(() => {
      if (this.provider.isConfigured()) {
        void this.syncOnce();
      }
    }, safeMs);
  }

  stopPolling(): void {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }
}

export const matchIngestionService = new MatchIngestionService();
