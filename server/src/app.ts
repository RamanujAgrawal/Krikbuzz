import express from 'express';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { getDb } from './db.js';
import { requireAdmin, requireAuth, signToken, type AuthRequest } from './auth.js';
import {
  computeMatchState,
  getBallsSince,
  getLeaderboard,
  getMatch,
  getUserPredictions,
  listMatches,
  submitPrediction,
} from './matchEngine.js';
import { askTheMatch, moderateChatMessage } from './aiService.js';
import {
  getSimulatorIntervalMs,
  isSimulatorPaused,
  setSimulatorPaused,
  simulateNextBall,
  type ManualOutcome,
} from './simulator.js';
import { matchIngestionService } from './services/MatchIngestionService.js';
import { wsHub } from './wsHub.js';
import type { ChatMessage, PredictionBucket, Role, User } from './types.js';

// In-memory sliding window rate limiter for chat: 5 messages per 10 seconds per user+match
const chatRateWindows = new Map<string, number[]>();
// In-memory password reset codes (15-min TTL)
const passwordResetCodes = new Map<string, { code: string; expiresAt: number }>();

export function resetRateLimitsForTest(): void {
  chatRateWindows.clear();
}

export function createApp() {
  const app = express();
  app.use(cors());
  app.use(express.json());

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  // Auth: Signup (always assigns 'fan' role on server)
  app.post('/api/auth/signup', async (req, res) => {
    try {
      const { email, password, name } = req.body as {
        email?: string;
        password?: string;
        name?: string;
      };
      if (!email || !password || !name) {
        res.status(400).json({ error: 'email, password, and name are required' });
        return;
      }
      if (password.length < 4) {
        res.status(400).json({ error: 'Password must be at least 4 characters' });
        return;
      }

      const db = getDb();
      const normalizedEmail = email.trim().toLowerCase();
      const existing = await db.execute({
        sql: 'SELECT id FROM users WHERE email = ?',
        args: [normalizedEmail],
      });
      if (existing.rows.length > 0) {
        res.status(409).json({ error: 'Email already registered' });
        return;
      }

      const id = `user-${crypto.randomUUID()}`;
      const passwordHash = await bcrypt.hash(password, 10);
      const now = new Date().toISOString();

      await db.execute({
        sql: `INSERT INTO users (id, email, password_hash, name, role, created_at)
              VALUES (?, ?, ?, ?, 'fan', ?)`,
        args: [id, normalizedEmail, passwordHash, name.trim(), now],
      });

      const user: User = { id, email: normalizedEmail, name: name.trim(), role: 'fan' };
      const token = signToken(user);
      res.status(201).json({ token, user });
    } catch (err) {
      console.error('Signup error:', err);
      res.status(500).json({ error: 'Failed to sign up' });
    }
  });

  // Auth: Login
  app.post('/api/auth/login', async (req, res) => {
    try {
      const { email, password } = req.body as { email?: string; password?: string };
      if (!email || !password) {
        res.status(400).json({ error: 'email and password are required' });
        return;
      }

      const db = getDb();
      const normalizedEmail = email.trim().toLowerCase();
      const result = await db.execute({
        sql: 'SELECT id, email, password_hash, name, role FROM users WHERE email = ?',
        args: [normalizedEmail],
      });

      if (result.rows.length === 0) {
        res.status(401).json({ error: 'Invalid credentials' });
        return;
      }

      const row = result.rows[0];
      const valid = await bcrypt.compare(password, String(row.password_hash));
      if (!valid) {
        res.status(401).json({ error: 'Invalid credentials' });
        return;
      }

      const user: User = {
        id: String(row.id),
        email: String(row.email),
        name: String(row.name),
        role: String(row.role) as Role,
      };
      const token = signToken(user);
      res.json({ token, user });
    } catch (err) {
      console.error('Login error:', err);
      res.status(500).json({ error: 'Failed to log in' });
    }
  });

  // Current user info
  app.get('/api/auth/me', requireAuth, (req: AuthRequest, res) => {
    res.json({ user: req.user });
  });

  // Auth: Forgot password (issues 6-digit reset code)
  app.post('/api/auth/forgot-password', async (req, res) => {
    try {
      const { email } = req.body as { email?: string };
      if (!email || !email.includes('@')) {
        res.status(400).json({ error: 'Valid email is required' });
        return;
      }
      const normalizedEmail = email.trim().toLowerCase();
      const db = getDb();
      const existing = await db.execute({
        sql: 'SELECT id FROM users WHERE email = ?',
        args: [normalizedEmail],
      });
      if (existing.rows.length === 0) {
        res.status(404).json({ error: 'No account found with that email' });
        return;
      }

      const code = String(Math.floor(100000 + Math.random() * 900000));
      passwordResetCodes.set(normalizedEmail, {
        code,
        expiresAt: Date.now() + 15 * 60 * 1000,
      });

      res.json({
        ok: true,
        message: 'Reset code generated (expires in 15 minutes).',
        resetCode: code,
      });
    } catch (err) {
      console.error('Forgot password error:', err);
      res.status(500).json({ error: 'Failed to generate reset code' });
    }
  });

  // Auth: Reset password with 6-digit code
  app.post('/api/auth/reset-password', async (req, res) => {
    try {
      const { email, code, newPassword } = req.body as {
        email?: string;
        code?: string;
        newPassword?: string;
      };
      if (!email || !code || !newPassword) {
        res.status(400).json({ error: 'email, code, and newPassword are required' });
        return;
      }
      if (newPassword.length < 4) {
        res.status(400).json({ error: 'New password must be at least 4 characters' });
        return;
      }

      const normalizedEmail = email.trim().toLowerCase();
      const entry = passwordResetCodes.get(normalizedEmail);
      if (!entry || entry.code !== code.trim() || Date.now() > entry.expiresAt) {
        res.status(400).json({ error: 'Invalid or expired reset code' });
        return;
      }

      const db = getDb();
      const passwordHash = await bcrypt.hash(newPassword, 10);
      await db.execute({
        sql: 'UPDATE users SET password_hash = ? WHERE email = ?',
        args: [passwordHash, normalizedEmail],
      });
      passwordResetCodes.delete(normalizedEmail);

      res.json({ ok: true, message: 'Password updated successfully. You can now sign in.' });
    } catch (err) {
      console.error('Reset password error:', err);
      res.status(500).json({ error: 'Failed to reset password' });
    }
  });

  // Auth: Change existing password (authenticated)
  app.post('/api/auth/change-password', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { currentPassword, newPassword } = req.body as {
        currentPassword?: string;
        newPassword?: string;
      };
      if (!currentPassword || !newPassword) {
        res.status(400).json({ error: 'currentPassword and newPassword are required' });
        return;
      }
      if (newPassword.length < 4) {
        res.status(400).json({ error: 'New password must be at least 4 characters' });
        return;
      }

      const db = getDb();
      const result = await db.execute({
        sql: 'SELECT password_hash FROM users WHERE id = ?',
        args: [req.user!.id],
      });
      if (result.rows.length === 0) {
        res.status(404).json({ error: 'User not found' });
        return;
      }

      const valid = await bcrypt.compare(currentPassword, String(result.rows[0].password_hash));
      if (!valid) {
        res.status(401).json({ error: 'Current password is incorrect' });
        return;
      }

      const newHash = await bcrypt.hash(newPassword, 10);
      await db.execute({
        sql: 'UPDATE users SET password_hash = ? WHERE id = ?',
        args: [newHash, req.user!.id],
      });

      res.json({ ok: true, message: 'Password changed successfully.' });
    } catch (err) {
      console.error('Change password error:', err);
      res.status(500).json({ error: 'Failed to change password' });
    }
  });

  // List matches (with live scoreboard summary & viewer count; limit completed to 10)
  app.get('/api/matches', async (_req, res) => {
    try {
      const baseMatches = await listMatches();
      const nonCompleted = baseMatches.filter((m) => m.status !== 'completed');
      const completed = baseMatches.filter((m) => m.status === 'completed').slice(0, 10);
      const selected = [...nonCompleted, ...completed];

      const matches = await Promise.all(
        selected.map(async (m) => {
          const state = await computeMatchState(m.id);
          return {
            ...m,
            viewerCount: wsHub.getConnectedCount(m.id),
            inningsList: state?.inningsList || [],
            scoreboard: state?.scoreboard || null,
          };
        })
      );
      res.json({ matches });
    } catch (err) {
      console.error('List matches error:', err);
      res.status(500).json({ error: 'Failed to fetch matches' });
    }
  });

  // Full match state (scoreboard, batters, bowlers, nextOverToPredict)
  app.get('/api/matches/:id', async (req, res) => {
    try {
      const matchId = String(req.params.id);
      if (matchId.startsWith('apish-')) {
        await matchIngestionService.ensureMatchSyncedOnDemand(matchId);
      }
      const state = await computeMatchState(matchId);
      if (!state) {
        res.status(404).json({ error: 'Match not found' });
        return;
      }
      res.json(state);
    } catch (err) {
      console.error('Get match state error:', err);
      res.status(500).json({ error: 'Failed to fetch match state' });
    }
  });

  // Balls replay endpoint
  app.get('/api/matches/:id/balls', async (req, res) => {
    try {
      const match = await getMatch(req.params.id);
      if (!match) {
        res.status(404).json({ error: 'Match not found' });
        return;
      }
      const since = req.query.since ? Math.max(0, parseInt(String(req.query.since), 10) || 0) : 0;
      const balls = await getBallsSince(req.params.id, since);
      res.json({ balls });
    } catch (err) {
      console.error('Get balls error:', err);
      res.status(500).json({ error: 'Failed to fetch balls' });
    }
  });

  // Submit prediction (authenticated fan/admin)
  app.post('/api/matches/:id/predictions', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { innings, over, bucket } = req.body as {
        innings?: number;
        over?: number;
        bucket?: PredictionBucket;
      };
      const result = await submitPrediction(
        String(req.params.id),
        req.user!,
        Number(innings),
        Number(over),
        bucket as PredictionBucket
      );
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.status(201).json({ prediction: result.prediction });
    } catch (err) {
      console.error('Prediction error:', err);
      res.status(500).json({ error: 'Failed to submit prediction' });
    }
  });

  // User's own predictions for a match
  app.get('/api/matches/:id/predictions/me', requireAuth, async (req: AuthRequest, res) => {
    try {
      const predictions = await getUserPredictions(String(req.params.id), req.user!.id);
      res.json({ predictions });
    } catch (err) {
      console.error('Get my predictions error:', err);
      res.status(500).json({ error: 'Failed to fetch predictions' });
    }
  });

  // Leaderboard
  app.get('/api/matches/:id/leaderboard', async (req, res) => {
    try {
      const match = await getMatch(req.params.id);
      if (!match) {
        res.status(404).json({ error: 'Match not found' });
        return;
      }
      const leaderboard = await getLeaderboard(req.params.id);
      res.json({ leaderboard });
    } catch (err) {
      console.error('Leaderboard error:', err);
      res.status(500).json({ error: 'Failed to fetch leaderboard' });
    }
  });

  // Get recent chat messages
  app.get('/api/matches/:id/chat', async (req, res) => {
    try {
      const match = await getMatch(req.params.id);
      if (!match) {
        res.status(404).json({ error: 'Match not found' });
        return;
      }
      const db = getDb();
      const rows = await db.execute({
        sql: 'SELECT * FROM chat_messages WHERE match_id = ? ORDER BY id DESC LIMIT 50',
        args: [req.params.id],
      });
      const messages: ChatMessage[] = rows.rows
        .map((r) => ({
          id: Number(r.id),
          matchId: String(r.match_id),
          userId: String(r.user_id),
          userName: String(r.user_name),
          text: String(r.text),
          createdAt: String(r.created_at),
        }))
        .reverse();
      res.json({ messages });
    } catch (err) {
      console.error('Get chat error:', err);
      res.status(500).json({ error: 'Failed to fetch chat' });
    }
  });

  // Post chat message (rate limited 5 per 10s + AI moderation -> 422)
  app.post('/api/matches/:id/chat', requireAuth, async (req: AuthRequest, res) => {
    try {
      const matchId = String(req.params.id);
      const match = await getMatch(matchId);
      if (!match) {
        res.status(404).json({ error: 'Match not found' });
        return;
      }

      const { text } = req.body as { text?: string };
      if (!text || typeof text !== 'string' || !text.trim()) {
        res.status(400).json({ error: 'Message text is required' });
        return;
      }

      // Rate limit: 5 messages per 10 seconds
      const nowMs = Date.now();
      const key = `${req.user!.id}:${matchId}`;
      const timestamps = (chatRateWindows.get(key) || []).filter((t) => nowMs - t < 10_000);
      if (timestamps.length >= 5) {
        chatRateWindows.set(key, timestamps);
        res.status(429).json({
          error: 'Rate limit exceeded: max 5 messages per 10 seconds.',
        });
        return;
      }

      // AI Moderation
      const mod = await moderateChatMessage(text);
      if (!mod.allowed) {
        res.status(422).json({
          error: mod.reason || 'Message blocked by AI moderation.',
        });
        return;
      }

      timestamps.push(nowMs);
      chatRateWindows.set(key, timestamps);

      const db = getDb();
      const nowIso = new Date().toISOString();
      const ins = await db.execute({
        sql: `INSERT INTO chat_messages (match_id, user_id, user_name, text, created_at)
              VALUES (?, ?, ?, ?, ?)`,
        args: [matchId, req.user!.id, req.user!.name, text.trim(), nowIso],
      });

      const message: ChatMessage = {
        id: Number(ins.lastInsertRowid),
        matchId,
        userId: req.user!.id,
        userName: req.user!.name,
        text: text.trim(),
        createdAt: nowIso,
      };

      await wsHub.broadcast(matchId, {
        type: 'chat',
        matchId,
        message,
      });

      res.status(201).json({ message });
    } catch (err) {
      console.error('Post chat error:', err);
      res.status(500).json({ error: 'Failed to post chat message' });
    }
  });

  // Ask the match (M6b grounded AI Q&A)
  app.post('/api/matches/:id/ask', async (req, res) => {
    try {
      const match = await getMatch(req.params.id);
      if (!match) {
        res.status(404).json({ error: 'Match not found' });
        return;
      }
      const { question } = req.body as { question?: string };
      if (!question || typeof question !== 'string' || !question.trim()) {
        res.status(400).json({ error: 'question is required' });
        return;
      }
      const answer = await askTheMatch(req.params.id, question);
      res.json({ answer });
    } catch (err) {
      console.error('Ask the match error:', err);
      res.status(500).json({ error: 'Failed to answer question' });
    }
  });

  // Innings summaries (G2)
  app.get('/api/matches/:id/summaries', async (req, res) => {
    try {
      const db = getDb();
      const rows = await db.execute({
        sql: 'SELECT * FROM innings_summaries WHERE match_id = ? ORDER BY innings ASC',
        args: [req.params.id],
      });
      const summaries = rows.rows.map((r) => ({
        matchId: String(r.match_id),
        innings: Number(r.innings),
        summary: String(r.summary),
        highlights: JSON.parse(String(r.highlights_json)) as string[],
        createdAt: String(r.created_at),
      }));
      res.json({ summaries });
    } catch (err) {
      console.error('Summaries error:', err);
      res.status(500).json({ error: 'Failed to fetch summaries' });
    }
  });

  // Provider commentary (commentary-only events stored separately from structured deliveries)
  app.get('/api/matches/:id/provider-commentary', async (req, res) => {
    const commentary = matchIngestionService.getProviderCommentary(String(req.params.id));
    res.json({ commentary });
  });

  // Provider synchronization status & manual sync (Admin only)
  app.get('/api/admin/provider-status', requireAuth, requireAdmin, (_req, res) => {
    res.json(matchIngestionService.getStatus());
  });

  app.post('/api/admin/provider-sync', requireAuth, requireAdmin, async (_req, res) => {
    const status = await matchIngestionService.syncOnce();
    res.json(status);
  });

  // Simulator status (Admin only)
  app.get('/api/matches/:id/simulator', requireAuth, requireAdmin, (_req, res) => {
    res.json({
      paused: isSimulatorPaused(),
      intervalMs: getSimulatorIntervalMs(),
    });
  });

  // Simulate next ball or pause/resume (Admin only, simulator matches only)
  app.post('/api/matches/:id/simulate', requireAuth, requireAdmin, async (req, res) => {
    try {
      const matchId = String(req.params.id);
      const match = await getMatch(matchId);
      if (!match) {
        res.status(404).json({ error: 'Match not found' });
        return;
      }
      if (match.source !== 'simulator') {
        res.status(400).json({ error: 'Manual simulation is only allowed for simulator matches' });
        return;
      }

      const { outcome, action } = (req.body || {}) as {
        outcome?: ManualOutcome;
        action?: 'pause' | 'resume';
      };

      if (action === 'pause') {
        setSimulatorPaused(true);
        res.json({ paused: true, intervalMs: getSimulatorIntervalMs() });
        return;
      }
      if (action === 'resume') {
        setSimulatorPaused(false);
        res.json({ paused: false, intervalMs: getSimulatorIntervalMs() });
        return;
      }

      const ball = await simulateNextBall(matchId, outcome);
      if (!ball) {
        res.status(400).json({ error: 'Match cannot simulate further' });
        return;
      }
      res.status(201).json({ ball });
    } catch (err) {
      console.error('Simulate error:', err);
      res.status(500).json({ error: 'Failed to simulate ball' });
    }
  });

  // Serve built client in production
  const clientDist = path.resolve(process.cwd(), 'dist', 'client');
  if (fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/ws')) {
        next();
        return;
      }
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  return app;
}
