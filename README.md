# Krikbuzz Live

A real-time, mobile-first cricket match centre with AI commentary, over predictions (**Bet & Win**), moderated fan chat, and grounded match Q&A—supporting both an always-live **Demo Match** and **Real Cricket Matches** via **API.SH (Cricbuzz)**.

**Live Deployment:** https://krikbuzz-live-a9uc.onrender.com/

---

## Setup

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment**
   Copy `.env.example` to `.env` (works out of the box with zero API keys using local SQLite and deterministic grounded AI fallbacks):
   ```bash
   cp .env.example .env
   ```

   ### Environment Variables

   | Variable | Default | Purpose |
   | :--- | :--- | :--- |
   | `PORT` | `3000` | HTTP & WebSocket server port |
   | `JWT_SECRET` | `change-me-in-production-krikbuzz-secret` | Secret for signing/verifying Bearer JWT tokens |
   | `DATABASE_URL` | `file:krikbuzz.db` | `@libsql/client` SQLite/LibSQL connection URL |
   | `SIMULATOR_INTERVAL_MS` | `2500` | Demo ball simulator interval in ms (`<= 3000`) |
   | `CRICKET_API_KEY` | *(optional)* | API.SH Cricbuzz key (`x-api-key` header, server-only) |
   | `CRICKET_API_BASE_URL` | `https://api.api.sh/cricbuzz/v1` | API.SH Cricbuzz base URL |
   | `CRICKET_SYNC_INTERVAL_MS` | `30000` | Active-viewer poll interval for API.SH (`120s` when idle) |
   | `GROQ_API_KEY` | *(optional)* | Groq API key for LLM commentary, moderation, Q&A, recaps |
   | `GEMINI_API_KEY` | *(optional)* | Gemini API key (alternative LLM provider) |
   | `OPENROUTER_API_KEY` | *(optional)* | OpenRouter API key (alternative LLM provider) |
   | `REDIS_URL` | *(optional)* | Redis URL for multi-instance WebSocket pub/sub (G1) |

3. **Run in development**
   ```bash
   npm run dev
   ```
   - Frontend (Vite): `http://localhost:5173`
   - Backend API & WebSocket: `http://localhost:3000`

4. **Build & run in production**
   ```bash
   npm run build
   npm start
   ```
   Serves both the built React PWA (`dist/client`) and `/api/*` + `/ws` (`dist/server`) on a single port (`3000`).

5. **Run tests**
   ```bash
   npm test
   ```
   Runs unit, contract (including 50-client WebSocket fan-out & reconnect replay), and API.SH ingestion/deduplication tests (`19` tests across `3` test files).

---

## Test & Showcase Logins

| Role | Email | Password | Capabilities |
| :--- | :--- | :--- | :--- |
| **Fan** | `fan@krikbuzz.live` | `fan123` | Predictions, Bet & Win leaderboard, Fan Chat, Profile password change |
| **Admin** | `admin@krikbuzz.live` | `admin123` | All fan features + Admin Drawer (Demo simulator controls & API.SH sync status) |

You can also create a new fan account at `/signup` (server always assigns `role: "fan"`), reset a forgotten password via `/login` → **Forgot password?**, or change your password in **Profile** (`/profile`).

---

## Dual Match Sources

- **Demo Match (`id: "demo"`, `source: "simulator"`)**: Always-live 5-over T20 match generating a delivery every `2.5s`, looping across cycles indefinitely while keeping `seq` strictly increasing.
- **Real Cricket Matches (`id: "apish-<externalId>"`, `source: "apish"`)**: Synced via `ApiShCricbuzzProvider` + `MatchIngestionService` into the shared `BallEventService`:
  - Uses viewer-aware polling (`30s` when watched, `120s` idle backoff), `next_cursor` commentary pagination backfill for earlier overs, and on-demand caching for completed matches.
  - Separates structured deliveries from commentary-only items so artificial `seq` numbers are never fabricated.
  - Manual ball simulation (`POST /api/matches/:id/simulate`) is blocked (`HTTP 400`) on real matches.

---

## Feature Status

| ID | Feature | Status | Notes |
| :--- | :--- | :--- | :--- |
| **M1** | Auth & Roles (`fan`, `admin`) | Done | JWT Bearer auth, bcryptjs hashing, server-enforced roles, forgot/reset/change password |
| **M2** | Live Feed & Scoreboard | Done | Sequenced deliveries (`seq`), legal-ball overs, runs, wickets, CRR, Over X strip (`WD`/`NB` badges), slideable Over-by-Over chart |
| **M3** | Realtime WS + Replay | Done | `/ws?matchId=<id>&since=<seq>` replays missed balls in order before live ones |
| **M4** | Predictions & Leaderboard | Done | **Bet & Win** (`/leaderboard`): `0-5`, `6-10`, `11+` buckets; locked on over start; 10/3/0 scoring |
| **M5** | Fan Chat + Rate Limit + AI Mod | Done | Realtime WS chat in **Bet & Win**, 5 msgs/10s limit (`429`), abuse blocked (`422`) |
| **M6** | AI Commentary & Ask the Match | Done | Non-blocking ball commentary; strictly grounded Q&A (`Krikbuzz AI`) with out-of-scope refusal |
| **M7** | Responsive UI & Accessibility | Done | Landing Page (`/`, `/schedule`, `/about`), Matches Hub, 3-col desktop / 2-col tablet / mobile Match Centre, ARIA live regions |
| **G1** | Redis Pub/Sub Multi-Instance Hub | Done | Optional `REDIS_URL` adapter in `wsHub.ts` with in-memory fallback |
| **G2** | AI Innings Summary (3 highlights) | Done | Generated and broadcast when each innings ends |
| **Bonus** | Wicket Push Notifications | Done | Web Notifications API toggle in navbar |
| **Bonus** | Offline Scorecard PWA | Done | `manifest.json`, Service Worker (`sw.js`), `localStorage` state cache |
| **Bonus** | Voice "Ask the Match" | Done | Web Speech API mic input in `Krikbuzz AI` |

---

## API Contract

### Health & Auth
- `GET /api/health` → `{ "status": "ok" }`
- `POST /api/auth/signup` `{ email, password, name }` → `{ "token", "user" }`
- `POST /api/auth/login` `{ email, password }` → `{ "token", "user" }`
- `GET /api/auth/me` (Bearer) → `{ "user" }`
- `POST /api/auth/forgot-password` `{ email }` → `{ "ok": true, "resetCode" }`
- `POST /api/auth/reset-password` `{ email, code, newPassword }`
- `POST /api/auth/change-password` (Bearer) `{ currentPassword, newPassword }`

### Matches, Replay & WebSocket
- `GET /api/matches` → `{ "matches": [...] }` (live, upcoming, demo, and up to 10 recently completed)
- `GET /api/matches/:id` → `{ match, scoreboard, inningsList, batters, bowlers, nextOverToPredict, lastSeq }`
- `GET /api/matches/:id/balls?since=<seq>` → `{ "balls": [...] }`
- `GET /api/matches/:id/provider-commentary` → `{ "commentary": [...] }`
- `WS /ws?matchId=<id>&since=<seq>` → JSON `{ "type": "ball", "seq": ... }`

### Predictions, Chat, AI & Admin
- `POST /api/matches/:id/predictions` (Bearer) `{ innings, over, bucket }`
- `GET /api/matches/:id/predictions/me` (Bearer)
- `GET /api/matches/:id/leaderboard`
- `GET /api/matches/:id/chat`
- `POST /api/matches/:id/chat` (Bearer) `{ text }`
- `POST /api/matches/:id/ask` `{ question }` → `{ "answer": "..." }`
- `GET /api/matches/:id/summaries`
- `POST /api/matches/:id/simulate` (Admin only, simulator matches only)
- `GET /api/matches/:id/simulator` (Admin only)
- `GET /api/admin/provider-status` (Admin only)
- `POST /api/admin/provider-sync` (Admin only)

---

## AI Usage Log

- **Ball Commentary (`generateBallCommentary`)**: Runs asynchronously after `BallEventService.ingestBall` records and broadcasts the ball, using only the delivery's structured fields (`batsman`, `bowler`, `runsOffBat`, `extras`, `extraType`, `isWicket`) so it never blocks the `<1s` live feed. Falls back to `fallbackBallCommentary` if no LLM key is set or the API times out.
- **Chat Moderation (`moderateChatMessage`)**: Combines a `<1ms` deterministic profanity/slur/threat filter with optional LLM classification (`Groq` / `Gemini` / `OpenRouter`); returns `HTTP 422` on abuse without consuming rate-limit quota.
- **Ask the Match (`askTheMatch`)**: Aggregates exact stats from SQLite (`computeMatchState` + `getBallsForCycle`) into a verified JSON context, rejects out-of-scope questions (weather, toss, historical matches, future winners), and instructs the LLM to cite only numbers present in the JSON.
- **Innings Summary (`generateInningsSummary`)**: Produces a 1-sentence summary and 3 grounded highlights at the end of each innings.
