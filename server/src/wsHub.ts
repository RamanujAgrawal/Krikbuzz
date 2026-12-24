import type { Server as HttpServer } from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import { createClient, type RedisClientType } from 'redis';
import { getBallsSince } from './matchEngine.js';
import type { BallEvent } from './types.js';

interface ClientState {
  ws: WebSocket;
  matchId: string;
  lastSentSeq: number;
  replaying: boolean;
  pendingLive: BallEvent[];
}

class WsHub {
  private wss: WebSocketServer | null = null;
  private clients = new Set<ClientState>();
  private redisPub: RedisClientType | null = null;
  private redisSub: RedisClientType | null = null;
  private redisEnabled = false;

  async init(server: HttpServer): Promise<void> {
    this.wss = new WebSocketServer({ server, path: '/ws' });

    this.wss.on('connection', async (ws, req) => {
      try {
        const url = new URL(req.url || '/ws', 'http://localhost');
        const matchId = url.searchParams.get('matchId') || 'demo';
        const sinceParam = url.searchParams.get('since');
        const sinceSeq = sinceParam ? Math.max(0, parseInt(sinceParam, 10) || 0) : 0;

        const state: ClientState = {
          ws,
          matchId,
          lastSentSeq: sinceSeq,
          replaying: true,
          pendingLive: [],
        };
        this.clients.add(state);

        ws.on('close', () => {
          this.clients.delete(state);
        });

        ws.on('error', () => {
          this.clients.delete(state);
        });

        // M3: Replay missed balls in order before delivering live ones
        const missed = await getBallsSince(matchId, sinceSeq);
        for (const ball of missed) {
          if (ws.readyState !== WebSocket.OPEN) break;
          if (ball.seq > state.lastSentSeq) {
            ws.send(JSON.stringify(ball));
            state.lastSentSeq = ball.seq;
          }
        }

        // Flush any live balls that arrived during async DB replay, preserving order
        state.pendingLive.sort((a, b) => a.seq - b.seq);
        for (const liveBall of state.pendingLive) {
          if (ws.readyState !== WebSocket.OPEN) break;
          if (liveBall.seq > state.lastSentSeq) {
            ws.send(JSON.stringify(liveBall));
            state.lastSentSeq = liveBall.seq;
          }
        }
        state.pendingLive = [];
        state.replaying = false;
      } catch (err) {
        console.error('WS connection setup error:', err);
        ws.close();
      }
    });

    await this.initRedis();
  }

  private async initRedis(): Promise<void> {
    const redisUrl = process.env.REDIS_URL;
    if (!redisUrl) return;

    try {
      this.redisPub = createClient({ url: redisUrl });
      this.redisSub = this.redisPub.duplicate();

      this.redisPub.on('error', (err) => console.warn('Redis pub error:', err.message));
      this.redisSub.on('error', (err) => console.warn('Redis sub error:', err.message));

      await this.redisPub.connect();
      await this.redisSub.connect();

      await this.redisSub.subscribe('krikbuzz:events', (raw) => {
        try {
          const parsed = JSON.parse(raw) as { matchId: string; payload: Record<string, unknown> };
          this.deliverLocally(parsed.matchId, parsed.payload);
        } catch (err) {
          console.error('Redis message parse error:', err);
        }
      });

      this.redisEnabled = true;
      console.log('WebSocket Hub: Redis pub/sub connected for multi-instance fan-out');
    } catch (err) {
      console.warn('Redis unavailable, falling back to in-memory WS hub:', (err as Error).message);
      this.redisEnabled = false;
    }
  }

  async broadcast(matchId: string, payload: Record<string, unknown>): Promise<void> {
    if (this.redisEnabled && this.redisPub) {
      try {
        await this.redisPub.publish('krikbuzz:events', JSON.stringify({ matchId, payload }));
        return;
      } catch (err) {
        console.warn('Redis publish failed, delivering locally:', (err as Error).message);
      }
    }
    this.deliverLocally(matchId, payload);
  }

  private deliverLocally(matchId: string, payload: Record<string, unknown>): void {
    const serialized = JSON.stringify(payload);
    const isBall = payload.type === 'ball' && typeof payload.seq === 'number';

    for (const client of this.clients) {
      if (client.matchId !== matchId) continue;
      if (client.ws.readyState !== WebSocket.OPEN) continue;

      if (isBall) {
        const ball = payload as unknown as BallEvent;
        if (client.replaying) {
          client.pendingLive.push(ball);
          continue;
        }
        if (ball.seq <= client.lastSentSeq) {
          continue; // deduplicate already-replayed ball
        }
        client.lastSentSeq = ball.seq;
      }

      client.ws.send(serialized);
    }
  }

  getConnectedCount(matchId?: string): number {
    if (!matchId) return this.clients.size;
    let count = 0;
    for (const c of this.clients) {
      if (c.matchId === matchId) count++;
    }
    return count;
  }

  async close(): Promise<void> {
    for (const client of this.clients) {
      client.ws.close();
    }
    this.clients.clear();
    if (this.wss) {
      await new Promise<void>((resolve) => this.wss!.close(() => resolve()));
      this.wss = null;
    }
    if (this.redisSub) await this.redisSub.quit().catch(() => {});
    if (this.redisPub) await this.redisPub.quit().catch(() => {});
  }
}

export const wsHub = new WsHub();
