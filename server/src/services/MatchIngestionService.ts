import { getDb } from '../db.js';
import { computeMatchState, getMatch } from '../matchEngine.js';
import type {
  CricketProvider,
  NormalizedMatch,
  ProviderCommentaryItem,
} from '../providers/CricketProvider.js';
import { ApiShCricbuzzProvider } from '../providers/ApiShCricbuzzProvider.js';
import { wsHub } from '../wsHub.js';
import { ballEventService } from './BallEventService.js';
import {
  getScorecardCache,
  setInningsSummaryCache,
  setScorecardCache,
} from './scorecardCache.js';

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

const VIEWER_TTL_MS = 120_000;
const DETAIL_COOLDOWN_MS = 10_000;
const IDLE_POLL_INTERVAL_MS = 120_000;

export class MatchIngestionService {
  private provider: CricketProvider;
  private pollTimer: NodeJS.Timeout | null = null;
  private pollingActive = false;
  private syncing = false;
  private providerCommentaryMap = new Map<string, ProviderCommentaryItem[]>();
  private recentViewers = new Map<string, number>();
  private lastDetailSyncAt = new Map<string, number>();
  private inFlightDetails = new Map<string, Promise<number>>();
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

  markMatchViewed(matchId: string): void {
    if (!matchId.startsWith('apish-')) return;
    this.recentViewers.set(matchId, Date.now() + VIEWER_TTL_MS);
  }

  hasActiveViewers(matchId: string): boolean {
    if (wsHub.getConnectedCount(matchId) > 0) return true;
    const exp = this.recentViewers.get(matchId);
    if (!exp) return false;
    if (Date.now() > exp) {
      this.recentViewers.delete(matchId);
      return false;
    }
    return true;
  }

  private hasAnyRealMatchViewers(): boolean {
    const now = Date.now();
    for (const [id, exp] of this.recentViewers.entries()) {
      if (now <= exp) return true;
      this.recentViewers.delete(id);
    }
    // Also check if any WS client is connected to a non-demo match
    return wsHub.getConnectedCount() > wsHub.getConnectedCount('demo');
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

  async syncMatchDetails(
    internalId: string,
    externalId: string,
    isLive: boolean,
    bypassCooldown = false
  ): Promise<number> {
    if (!this.provider.isConfigured()) return 0;

    const existingInFlight = this.inFlightDetails.get(internalId);
    if (existingInFlight) return existingInFlight;

    const lastAt = this.lastDetailSyncAt.get(internalId) || 0;
    if (!bypassCooldown && Date.now() - lastAt < DETAIL_COOLDOWN_MS) {
      return 0;
    }

    const db = getDb();
    // Completed matches are immutable: if already stored, never re-fetch from API.SH
    if (!isLive) {
      const ballCheck = await db.execute({
        sql: 'SELECT COUNT(*) AS cnt FROM balls WHERE match_id = ?',
        args: [internalId],
      });
      if (Number(ballCheck.rows[0].cnt) > 0 && getScorecardCache(internalId, 1)) {
        return 0;
      }
    }

    const task = (async () => {
      let newBalls = 0;
      try {
        let needsBackfill = false;
        if (isLive) {
          const ov1Check = await db.execute({
            sql: 'SELECT COUNT(*) AS cnt FROM balls WHERE match_id = ? AND over_num = 1',
            args: [internalId],
          });
          needsBackfill = Number(ov1Check.rows[0].cnt) === 0;
        }

        const detail = await this.provider.fetchMatchDetails(externalId, {
          backfill: needsBackfill,
        });
        this.lastDetailSyncAt.set(internalId, Date.now());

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
              newBalls++;
            }
          }
          if (isLive) {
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
        console.warn(`Detail sync error for ${externalId}:`, (detailErr as Error).message);
      } finally {
        this.inFlightDetails.delete(internalId);
        this.status.requestsUsed = this.provider.getRequestCount();
      }
      return newBalls;
    })();

    this.inFlightDetails.set(internalId, task);
    return task;
  }

  /**
   * Triggers an on-demand detail sync when a user opens a real match page.
   */
  async ensureMatchSyncedOnDemand(matchId: string): Promise<void> {
    if (!matchId.startsWith('apish-') || !this.provider.isConfigured()) return;
    this.markMatchViewed(matchId);
    const match = await getMatch(matchId);
    if (!match || match.source !== 'apish' || !match.externalId) return;
    if (match.status === 'upcoming') return;
    const newBalls = await this.syncMatchDetails(
      matchId,
      match.externalId,
      match.status === 'live'
    );
    if (newBalls > 0) {
      this.status.ballsIngested += newBalls;
    }
  }

  async syncOnce(options?: { viewerAware?: boolean }): Promise<ProviderSyncStatus> {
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

      for (const m of matches) {
        const internalId = await this.upsertMatch(m);
        if (m.inningsScores && m.inningsScores.length > 0) {
          setInningsSummaryCache(internalId, m.inningsScores);
        }

        // In viewerAware background mode, only fetch /scorecard + /commentary for live matches
        // that currently have at least one active viewer (saves massive API credits).
        const shouldFetchDetails = options?.viewerAware
          ? m.status === 'live' && this.hasActiveViewers(internalId)
          : m.status === 'live';

        if (shouldFetchDetails) {
          newBallsCount += await this.syncMatchDetails(
            internalId,
            m.externalId,
            true,
            !options?.viewerAware
          );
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

  private scheduleNextPoll(): void {
    if (!this.pollingActive) return;
    const delay = this.hasAnyRealMatchViewers()
      ? this.status.intervalMs
      : Math.max(this.status.intervalMs * 4, IDLE_POLL_INTERVAL_MS);

    this.pollTimer = setTimeout(async () => {
      if (this.provider.isConfigured()) {
        await this.syncOnce({ viewerAware: true });
      }
      this.scheduleNextPoll();
    }, delay);
  }

  startPolling(intervalMs = 30000): void {
    if (this.pollingActive) return;
    this.pollingActive = true;
    this.status.intervalMs = Math.max(10000, intervalMs);

    if (this.provider.isConfigured()) {
      void this.syncOnce({ viewerAware: true }).then(() => this.scheduleNextPoll());
    } else {
      this.scheduleNextPoll();
    }
  }

  stopPolling(): void {
    this.pollingActive = false;
    if (this.pollTimer) {
      clearTimeout(this.pollTimer);
      this.pollTimer = null;
    }
  }
}

export const matchIngestionService = new MatchIngestionService();
