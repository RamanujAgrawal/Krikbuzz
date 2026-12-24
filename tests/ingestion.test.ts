import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import http from 'http';
import request from 'supertest';
import { WebSocket } from 'ws';
import { createClient } from '@libsql/client';
import { initDb, setDbForTest } from '../server/src/db.js';
import { createApp } from '../server/src/app.js';
import { wsHub } from '../server/src/wsHub.js';
import {
  ApiShCricbuzzProvider,
  mapApiShStatus,
  normalizeApiShDelivery,
  normalizeApiShMatch,
  parseApiShOverBall,
} from '../server/src/providers/ApiShCricbuzzProvider.js';
import type { CricketProvider } from '../server/src/providers/CricketProvider.js';
import { MatchIngestionService } from '../server/src/services/MatchIngestionService.js';

let server: http.Server;
let baseUrl: string;
let wsBaseUrl: string;
let adminToken: string;

beforeAll(async () => {
  const testClient = createClient({ url: ':memory:' });
  setDbForTest(testClient);
  await initDb();

  const app = createApp();
  server = http.createServer(app);
  await wsHub.init(server);

  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = server.address() as { port: number };
  baseUrl = `http://127.0.0.1:${addr.port}`;
  wsBaseUrl = `ws://127.0.0.1:${addr.port}/ws`;

  const loginRes = await request(baseUrl).post('/api/auth/login').send({
    email: 'admin@krikbuzz.live',
    password: 'admin123',
  });
  adminToken = loginRes.body.token;
});

afterAll(async () => {
  vi.unstubAllGlobals();
  await wsHub.close();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

describe('API.SH Cricbuzz Provider Normalization & Auth', () => {
  it('parses API.SH over.ball notation and match statuses accurately', () => {
    expect(parseApiShOverBall('0.1')).toEqual({ over: 1, ballInOver: 1 });
    expect(parseApiShOverBall('18.6')).toEqual({ over: 19, ballInOver: 6 });
    expect(parseApiShOverBall('invalid')).toBeNull();

    expect(mapApiShStatus('In Progress', 'India opt to bat')).toBe('live');
    expect(mapApiShStatus('Complete', 'India won by 5 wkts')).toBe('completed');
    expect(mapApiShStatus('Preview', 'Starts at 19:30')).toBe('upcoming');
  });

  it('normalizes API.SH match payloads and separates structured deliveries from commentary-only text', () => {
    const match = normalizeApiShMatch({
      match_id: 88123,
      description: '1st T20I',
      format: 'T20',
      state: 'In Progress',
      status: 'India 45/1 (5.2 ov)',
      team1: { id: 2, name: 'India', short_name: 'IND' },
      team2: { id: 4, name: 'Australia', short_name: 'AUS' },
      venue: { ground: 'Wankhede Stadium', city: 'Mumbai' },
    });

    expect(match.externalId).toBe('88123');
    expect(match.teamAShort).toBe('IND');
    expect(match.status).toBe('live');
    expect(match.venue).toBe('Wankhede Stadium, Mumbai');

    // Structured delivery (matching real API.SH commentary item) -> normalized
    const structured = normalizeApiShDelivery({
      timestamp: 1798112375349,
      innings_id: 1,
      over: 0.4,
      batter: { id: 14114, name: 'Virat Kohli' },
      bowler: { id: 15661, name: 'Mitchell Starc' },
      events: ['four'],
      text: 'Mitchell Starc to Virat Kohli, FOUR, crisp cover drive!',
    });
    expect(structured).not.toBeNull();
    expect(structured!.over).toBe(1);
    expect(structured!.ballInOver).toBe(4);
    expect(structured!.runsOffBat).toBe(4);

    // Commentary-only event (no bowler/over) -> must NOT fabricate a delivery
    const commOnly = normalizeApiShDelivery({
      timestamp: 1798118777623,
      over: null,
      batter: null,
      bowler: null,
      text: 'Drinks break on the field.',
    });
    expect(commOnly).toBeNull();
  });

  it('sends x-api-key header to configured API.SH base URL and tracks request count', async () => {
    process.env.CRICKET_API_KEY = 'test-apish-key';
    process.env.CRICKET_API_BASE_URL = 'https://api.api.sh/cricbuzz/v1';

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        matches: [
          {
            matchId: 777,
            matchFormat: 'T20',
            state: 'In Progress',
            status: 'Live',
            team1: { teamName: 'India', teamSName: 'IND' },
            team2: { teamName: 'England', teamSName: 'ENG' },
          },
        ],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const provider = new ApiShCricbuzzProvider();
    expect(provider.isConfigured()).toBe(true);
    const matches = await provider.fetchMatches();
    expect(matches).toHaveLength(1);
    expect(matches[0].externalId).toBe('777');
    expect(provider.getRequestCount()).toBe(1);
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.api.sh/cricbuzz/v1/matches',
      expect.objectContaining({
        headers: expect.objectContaining({ 'x-api-key': 'test-apish-key' }),
      })
    );

    delete process.env.CRICKET_API_KEY;
    delete process.env.CRICKET_API_BASE_URL;
  });
});

describe('MatchIngestionService Deduplication, Replay & Guardrails (API.SH)', () => {
  it('ingests API.SH matches, keeps commentary-only separate, deduplicates deliveries, replays via WS, and blocks manual simulate', async () => {
    let callCount = 0;
    const mockProvider: CricketProvider = {
      name: 'apish',
      isConfigured: () => true,
      getRequestCount: () => callCount * 2,
      fetchMatches: async () => [
        {
          externalId: '999',
          title: 'India vs England',
          teamA: 'India',
          teamB: 'England',
          teamAShort: 'IND',
          teamBShort: 'ENG',
          format: 'T20I',
          oversLimit: 20,
          status: 'live',
          providerStatus: 'In Progress',
          currentInnings: 1,
          battingTeam: 'India',
          bowlingTeam: 'England',
          venue: 'Eden Gardens, Kolkata',
        },
      ],
      fetchMatchDetails: async (externalId) => {
        callCount++;
        if (externalId !== '999') return null;
        const deliveries = [
          {
            externalEventId: 'ev-1',
            innings: 1,
            over: 1,
            ballInOver: 1,
            isLegal: true,
            batsman: 'Rohit Sharma',
            nonStriker: 'Virat Kohli',
            bowler: 'Jofra Archer',
            runsOffBat: 4,
            extras: 0,
            extraType: null,
            isWicket: false,
            wicketType: null,
            dismissedPlayer: null,
          },
          {
            externalEventId: 'ev-2',
            innings: 1,
            over: 1,
            ballInOver: 2,
            isLegal: true,
            batsman: 'Rohit Sharma',
            nonStriker: 'Virat Kohli',
            bowler: 'Jofra Archer',
            runsOffBat: 6,
            extras: 0,
            extraType: null,
            isWicket: false,
            wicketType: null,
            dismissedPlayer: null,
          },
        ];
        if (callCount >= 2) {
          deliveries.push({
            externalEventId: 'ev-3',
            innings: 1,
            over: 1,
            ballInOver: 3,
            isLegal: true,
            batsman: 'Rohit Sharma',
            nonStriker: 'Virat Kohli',
            bowler: 'Jofra Archer',
            runsOffBat: 1,
            extras: 0,
            extraType: null,
            isWicket: false,
            wicketType: null,
            dismissedPlayer: null,
          });
        }
        return {
          match: {
            externalId: '999',
            title: 'India vs England',
            teamA: 'India',
            teamB: 'England',
            teamAShort: 'IND',
            teamBShort: 'ENG',
            format: 'T20I',
            oversLimit: 20,
            status: 'live',
            providerStatus: 'In Progress',
            currentInnings: 1,
            battingTeam: 'India',
            bowlingTeam: 'England',
            venue: 'Eden Gardens, Kolkata',
          },
          deliveries,
          providerCommentary: [
            { externalId: 'comm-only-1', text: 'Play resumes after drinks break.' },
          ],
        };
      },
    };

    const ingestion = new MatchIngestionService(mockProvider);
    const status1 = await ingestion.syncOnce();
    expect(status1.status).toBe('ok');
    expect(status1.provider).toBe('apish');
    expect(status1.ballsIngested).toBe(2);
    expect(ingestion.getProviderCommentary('apish-999')).toHaveLength(1);

    // Second sync returns ev-1, ev-2 (duplicates) + ev-3 (new)
    const status2 = await ingestion.syncOnce();
    expect(status2.ballsIngested).toBe(3);

    // Verify balls stored with seq 1, 2, 3 (commentary-only did NOT get a ball seq)
    const ballsRes = await request(baseUrl).get('/api/matches/apish-999/balls?since=0');
    expect(ballsRes.status).toBe(200);
    expect(ballsRes.body.balls.map((b: { seq: number }) => b.seq)).toEqual([1, 2, 3]);

    // Verify WS replay since=1 delivers seq 2 and 3 in order
    const replayed: number[] = [];
    const ws = new WebSocket(`${wsBaseUrl}?matchId=apish-999&since=1`);
    await new Promise<void>((resolve, reject) => {
      ws.on('message', (raw) => {
        const msg = JSON.parse(raw.toString());
        if (msg.type === 'ball') {
          replayed.push(msg.seq);
          if (replayed.length === 2) resolve();
        }
      });
      ws.on('error', reject);
    });
    ws.close();
    expect(replayed).toEqual([2, 3]);

    // Verify manual simulation is rejected for API.SH real matches (400)
    const simReal = await request(baseUrl)
      .post('/api/matches/apish-999/simulate')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(simReal.status).toBe(400);

    // Verify demo match still simulates cleanly
    const simDemo = await request(baseUrl)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(simDemo.status).toBe(201);
  });

  it('handles API.SH provider outages gracefully without crashing', async () => {
    const failingProvider: CricketProvider = {
      name: 'apish',
      isConfigured: () => true,
      getRequestCount: () => 1,
      fetchMatches: async () => {
        throw new Error('API.SH HTTP 503');
      },
      fetchMatchDetails: async () => null,
    };

    const ingestion = new MatchIngestionService(failingProvider);
    const status = await ingestion.syncOnce();
    expect(status.status).toBe('error');
    expect(status.lastError).toContain('503');
  });
});
