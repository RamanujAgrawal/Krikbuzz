import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import http from 'http';
import request from 'supertest';
import { WebSocket } from 'ws';
import { createClient } from '@libsql/client';
import { initDb, setDbForTest } from '../server/src/db.js';
import { createApp, resetRateLimitsForTest } from '../server/src/app.js';
import { wsHub } from '../server/src/wsHub.js';
import { recordBall } from '../server/src/matchEngine.js';

let server: http.Server;
let baseUrl: string;
let wsBaseUrl: string;
let fanToken: string;
let adminToken: string;

beforeAll(async () => {
  const testClient = createClient({ url: ':memory:' });
  setDbForTest(testClient);
  await initDb();
  resetRateLimitsForTest();

  const app = createApp();
  server = http.createServer(app);
  await wsHub.init(server);

  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = server.address() as { port: number };
  baseUrl = `http://127.0.0.1:${addr.port}`;
  wsBaseUrl = `ws://127.0.0.1:${addr.port}/ws`;
});

afterAll(async () => {
  await wsHub.close();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

describe('Krikbuzz Live Contract Tests', () => {
  it('GET /api/health returns { status: "ok" }', async () => {
    const res = await request(baseUrl).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('Auth signup/login enforces fan role on signup and allows admin login', async () => {
    const signupRes = await request(baseUrl).post('/api/auth/signup').send({
      email: 'newfan@example.com',
      password: 'password123',
      name: 'New Fan',
      role: 'admin', // attempted privilege escalation must be ignored
    });
    expect(signupRes.status).toBe(201);
    expect(signupRes.body.token).toBeTruthy();
    expect(signupRes.body.user.role).toBe('fan');
    fanToken = signupRes.body.token;

    const adminLogin = await request(baseUrl).post('/api/auth/login').send({
      email: 'admin@krikbuzz.live',
      password: 'admin123',
    });
    expect(adminLogin.status).toBe(200);
    expect(adminLogin.body.user.role).toBe('admin');
    adminToken = adminLogin.body.token;
  });

  it('Auth supports forgot-password, reset-password, and change-password', async () => {
    const forgotRes = await request(baseUrl)
      .post('/api/auth/forgot-password')
      .send({ email: 'newfan@example.com' });
    expect(forgotRes.status).toBe(200);
    expect(forgotRes.body.resetCode).toBeTruthy();

    const resetRes = await request(baseUrl)
      .post('/api/auth/reset-password')
      .send({
        email: 'newfan@example.com',
        code: forgotRes.body.resetCode,
        newPassword: 'newpassword1',
      });
    expect(resetRes.status).toBe(200);

    const loginNew = await request(baseUrl)
      .post('/api/auth/login')
      .send({ email: 'newfan@example.com', password: 'newpassword1' });
    expect(loginNew.status).toBe(200);

    const changeRes = await request(baseUrl)
      .post('/api/auth/change-password')
      .set('Authorization', `Bearer ${loginNew.body.token}`)
      .send({ currentPassword: 'newpassword1', newPassword: 'password123' });
    expect(changeRes.status).toBe(200);

    const loginFinal = await request(baseUrl)
      .post('/api/auth/login')
      .send({ email: 'newfan@example.com', password: 'password123' });
    expect(loginFinal.status).toBe(200);
  });

  it('POST /api/matches/:id/simulate is admin-only', async () => {
    const unauth = await request(baseUrl).post('/api/matches/demo/simulate');
    expect(unauth.status).toBe(401);

    const fanAttempt = await request(baseUrl)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${fanToken}`);
    expect(fanAttempt.status).toBe(403);

    const adminAttempt = await request(baseUrl)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminAttempt.status).toBe(201);
    expect(adminAttempt.body.ball.seq).toBe(1);
  });

  it('GET /api/matches and /balls?since=<seq> return sequenced balls', async () => {
    const matchesRes = await request(baseUrl).get('/api/matches');
    expect(matchesRes.status).toBe(200);
    expect(matchesRes.body.matches.some((m: { id: string }) => m.id === 'demo')).toBe(true);

    // Simulate a second ball
    await request(baseUrl)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${adminToken}`);

    const ballsRes = await request(baseUrl).get('/api/matches/demo/balls?since=1');
    expect(ballsRes.status).toBe(200);
    expect(ballsRes.body.balls.length).toBe(1);
    expect(ballsRes.body.balls[0].seq).toBe(2);
  });

  it('WebSocket replays missed balls in order and fans out live balls to 50 clients within 1s', async () => {
    // Connect 1 reconnecting client with since=1 -> should immediately receive seq=2
    const reconnectClient = new WebSocket(`${wsBaseUrl}?matchId=demo&since=1`);
    const replayed: number[] = [];

    await new Promise<void>((resolve, reject) => {
      reconnectClient.on('message', (data) => {
        const msg = JSON.parse(data.toString());
        if (msg.type === 'ball') {
          replayed.push(msg.seq);
          if (msg.seq === 2) resolve();
        }
      });
      reconnectClient.on('error', reject);
    });
    expect(replayed).toEqual([2]);

    // Connect 50 concurrent clients at since=2
    const clients: WebSocket[] = [];
    const receivedByClient = new Array<number>(50).fill(0);

    await Promise.all(
      Array.from({ length: 50 }, (_, idx) => {
        return new Promise<void>((resolve, reject) => {
          const ws = new WebSocket(`${wsBaseUrl}?matchId=demo&since=2`);
          clients.push(ws);
          ws.on('open', () => resolve());
          ws.on('error', reject);
          ws.on('message', (data) => {
            const msg = JSON.parse(data.toString());
            if (msg.type === 'ball' && msg.seq === 3) {
              receivedByClient[idx] = Date.now();
            }
          });
        });
      })
    );

    const start = Date.now();
    await request(baseUrl)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${adminToken}`);

    // Wait up to 1000ms for all 50 clients to receive seq=3
    await new Promise<void>((resolve, reject) => {
      const deadline = setTimeout(() => reject(new Error('Timeout waiting for 50 WS clients')), 1000);
      const check = setInterval(() => {
        if (receivedByClient.every((t) => t > 0)) {
          clearInterval(check);
          clearTimeout(deadline);
          resolve();
        }
      }, 15);
    });

    const elapsed = Math.max(...receivedByClient) - start;
    expect(elapsed).toBeLessThan(1000);

    reconnectClient.close();
    clients.forEach((c) => c.close());
  });

  it('Predictions lock when over starts, prevent duplicates, and score after over completes', async () => {
    // Over 1 already started, so predicting Over 1 must be locked (409)
    const lockedRes = await request(baseUrl)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ innings: 1, over: 1, bucket: '6-10' });
    expect(lockedRes.status).toBe(409);

    // Predict Over 2 (not started yet)
    const predRes = await request(baseUrl)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ innings: 1, over: 2, bucket: '6-10' });
    expect(predRes.status).toBe(201);

    // Duplicate prediction for Over 2 must fail (409)
    const dupRes = await request(baseUrl)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ innings: 1, over: 2, bucket: '0-5' });
    expect(dupRes.status).toBe(409);

    // Bowl 6 legal balls in Over 2 totaling 8 runs -> '6-10' -> +10 points!
    for (let b = 1; b <= 6; b++) {
      await recordBall('demo', {
        innings: 1,
        over: 2,
        ballInOver: b,
        isLegal: true,
        batsman: 'Virat Kohli',
        nonStriker: 'Rohit Sharma',
        bowler: 'Pat Cummins',
        runsOffBat: b <= 2 ? 4 : 0,
        extras: 0,
        extraType: null,
        isWicket: false,
        wicketType: null,
        dismissedPlayer: null,
        commentary: 'test ball',
      });
    }

    const lbRes = await request(baseUrl).get('/api/matches/demo/leaderboard');
    expect(lbRes.status).toBe(200);
    expect(lbRes.body.leaderboard[0].points).toBe(10);
    expect(lbRes.body.leaderboard[0].exactHits).toBe(1);
  });

  it('Fan chat enforces AI moderation (422) and rate limit (5 per 10s -> 429)', async () => {
    const modRes = await request(baseUrl)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ text: 'You asshole!' });
    expect(modRes.status).toBe(422);

    for (let i = 1; i <= 5; i++) {
      const okRes = await request(baseUrl)
        .post('/api/matches/demo/chat')
        .set('Authorization', `Bearer ${fanToken}`)
        .send({ text: `Go India! #${i}` });
      expect(okRes.status).toBe(201);
    }

    const rateRes = await request(baseUrl)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ text: '6th message too fast' });
    expect(rateRes.status).toBe(429);
  });

  it('Ask the match answers grounded stats and refuses out-of-scope questions', async () => {
    const topRes = await request(baseUrl)
      .post('/api/matches/demo/ask')
      .send({ question: 'Who is the top scorer?' });
    expect(topRes.status).toBe(200);
    expect(topRes.body.answer.toLowerCase()).toContain('runs');

    const refuseRes = await request(baseUrl)
      .post('/api/matches/demo/ask')
      .send({ question: 'What is the weather forecast and who won the 2011 World Cup?' });
    expect(refuseRes.status).toBe(200);
    expect(refuseRes.body.answer.toLowerCase()).toMatch(/can't answer|stored match data|not/);
  });
});
