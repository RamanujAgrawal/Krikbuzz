import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import http from 'http';
import request from 'supertest';
import { WebSocket } from 'ws';
import { createClient } from '@libsql/client';
import { initDb, setDbForTest } from '../server/src/db.js';
import { createApp } from '../server/src/app.js';
import { wsHub } from '../server/src/wsHub.js';
import {
  mapSportmonksStatus,
  normalizeSportmonksBall,
  normalizeSportmonksFixture,
  parseSportmonksOverBall,
} from '../server/src/providers/SportmonksProvider.js';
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
  await wsHub.close();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

describe('Sportmonks Provider Normalization', () => {
  it('parses Sportmonks ball notation and statuses accurately', () => {
    expect(parseSportmonksOverBall('0.1')).toEqual({ over: 1, ballInOver: 1 });
    expect(parseSportmonksOverBall('18.6')).toEqual({ over: 19, ballInOver: 6 });

    expect(mapSportmonksStatus('1st Innings', true)).toBe('live');
    expect(mapSportmonksStatus('Finished', false)).toBe('completed');
    expect(mapSportmonksStatus('NS', false)).toBe('upcoming');
  });

  it('normalizes Sportmonks fixture and ball payloads', () => {
    const match = normalizeSportmonksFixture({
      id: 999,
      type: 'T20I',
      status: '1st Innings',
      live: true,
      localteam_id: 10,
      visitorteam_id: 20,
      localteam: { id: 10, name: 'India', code: 'IND' },
      visitorteam: { id: 20, name: 'England', code: 'ENG' },
      venue: { name: 'Eden Gardens', city: 'Kolkata' },
      runs: [{ team_id: 10, inning: 1, score: 42, overs: 4.2 }],
    });

    expect(match.externalId).toBe('999');
    expect(match.teamAShort).toBe('IND');
    expect(match.status).toBe('live');
    expect(match.battingTeam).toBe('India');
    expect(match.venue).toBe('Eden Gardens, Kolkata');

    const ball = normalizeSportmonksBall({
      id: 5001,
      ball: '0.4',
      scoreboard: 'S1',
      batsman: { fullname: 'Virat Kohli' },
      bowler: { fullname: 'Jofra Archer' },
      score: { name: 'Four', runs: 4, four: true, ball: true },
    });

    expect(ball.externalEventId).toBe('5001');
    expect(ball.over).toBe(1);
    expect(ball.ballInOver).toBe(4);
    expect(ball.runsOffBat).toBe(4);
    expect(ball.isLegal).toBe(true);
    expect(ball.isWicket).toBe(false);
  });
});

describe('MatchIngestionService Deduplication, Replay & Guardrails', () => {
  it('ingests real matches, deduplicates repeated deliveries, replays via WS, and blocks manual simulate', async () => {
    let callCount = 0;
    const mockProvider: CricketProvider = {
      name: 'sportmonks',
      isConfigured: () => true,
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
          providerStatus: '1st Innings',
          currentInnings: 1,
          battingTeam: 'India',
          bowlingTeam: 'England',
          venue: 'Eden Gardens, Kolkata',
        },
        {
          externalId: '1000',
          title: 'Australia vs South Africa',
          teamA: 'Australia',
          teamB: 'South Africa',
          teamAShort: 'AUS',
          teamBShort: 'RSA',
          format: 'ODI',
          oversLimit: 50,
          status: 'upcoming',
          providerStatus: 'NS',
          currentInnings: 1,
          battingTeam: 'Australia',
          bowlingTeam: 'South Africa',
          venue: 'MCG',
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
            providerStatus: '1st Innings',
            currentInnings: 1,
            battingTeam: 'India',
            bowlingTeam: 'England',
            venue: 'Eden Gardens, Kolkata',
          },
          deliveries,
        };
      },
    };

    const ingestion = new MatchIngestionService(mockProvider);
    const status1 = await ingestion.syncOnce();
    expect(status1.status).toBe('ok');
    expect(status1.matchesSynced).toBe(2);
    expect(status1.ballsIngested).toBe(2);

    // Second sync returns ev-1, ev-2 (duplicates) + ev-3 (new)
    const status2 = await ingestion.syncOnce();
    expect(status2.ballsIngested).toBe(3);

    // Verify balls stored with seq 1, 2, 3 (no duplicates)
    const ballsRes = await request(baseUrl).get('/api/matches/sm-999/balls?since=0');
    expect(ballsRes.status).toBe(200);
    expect(ballsRes.body.balls.map((b: { seq: number }) => b.seq)).toEqual([1, 2, 3]);

    // Verify WS replay since=1 delivers seq 2 and 3 in order
    const replayed: number[] = [];
    const ws = new WebSocket(`${wsBaseUrl}?matchId=sm-999&since=1`);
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

    // Verify manual simulation is rejected for real matches (400)
    const simReal = await request(baseUrl)
      .post('/api/matches/sm-999/simulate')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(simReal.status).toBe(400);

    // Verify demo match still simulates cleanly
    const simDemo = await request(baseUrl)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(simDemo.status).toBe(201);
  });

  it('handles provider outages gracefully without crashing', async () => {
    const failingProvider: CricketProvider = {
      name: 'sportmonks',
      isConfigured: () => true,
      fetchMatches: async () => {
        throw new Error('Sportmonks HTTP 503');
      },
      fetchMatchDetails: async () => null,
    };

    const ingestion = new MatchIngestionService(failingProvider);
    const status = await ingestion.syncOnce();
    expect(status.status).toBe('error');
    expect(status.lastError).toContain('503');
  });
});
