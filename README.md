# Krikbuzz Live

A real-time, mobile-first cricket match centre with AI commentary, over predictions, moderated fan chat, and grounded match Q&A.

## Setup

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment**
   Copy `.env.example` to `.env` (optional — works out of the box with zero API keys using local SQLite and deterministic grounded AI fallbacks):
   ```bash
   cp .env.example .env
   ```
   Optional LLM keys supported: `GEMINI_API_KEY`, `GROQ_API_KEY`, or `OPENROUTER_API_KEY`.
   Optional API.SH Cricbuzz API credentials for real matches: `CRICKET_API_KEY` and `CRICKET_API_BASE_URL=https://api.api.sh/cricbuzz/v1` (never exposed to the frontend; polls every `CRICKET_SYNC_INTERVAL_MS`, default `30000`ms).
   Optional Redis pub/sub for multi-instance WebSocket scaling (G1): `REDIS_URL=redis://localhost:6379`.

### Dual Match Sources
- **Demo Match (`id: "demo"`, `source: "simulator"`)**: Always-live simulated match generating a delivery every 2.5s indefinitely.
- **Real Cricket Matches (`id: "apish-<externalId>"`, `source: "apish"`)**: Synced via `ApiShCricbuzzProvider` + `MatchIngestionService` into the shared `BallEventService`, supporting deduplicated structured delivery ingestion, separate commentary-only storage, increasing `seq`, WebSocket replay, predictions, chat, and grounded AI Q&A. Manual simulation is disabled for real matches.

3. **Run in development**
   ```bash
   npm run dev
   ```
   - Frontend: `http://localhost:5173`
   - Backend API & WebSocket: `http://localhost:3000`

4. **Build & run in production**
   ```bash
   npm run build
   npm start
   ```
   Serves both the built React PWA and `/api/*` + `/ws` on `http://localhost:3000`.

5. **Run tests**
   ```bash
   npm test
   ```

## Test Logins

| Role | Email | Password |
| :--- | :--- | :--- |
| **Fan** | `fan@krikbuzz.live` | `fan123` |
| **Admin** | `admin@krikbuzz.live` | `admin123` |

You can also sign up as a new fan via the UI or `POST /api/auth/signup` (server always assigns `role: "fan"`).

## Feature Status

| ID | Feature | Status | Notes |
| :--- | :--- | :--- | :--- |
| **M1** | Auth & Roles (`fan`, `admin`) | Done | JWT Bearer auth, bcryptjs password hashing, server-side role enforcement |
| **M2** | Live Feed & Scoreboard | Done | Sequenced deliveries (`seq`), legal-ball overs, runs, wickets, CRR |
| **M3** | Realtime WS + Replay | Done | `/ws?matchId=<id>&since=<seq>` replays missed balls in order before live ones |
| **M4** | Over Predictions & Leaderboard | Done | `0-5`, `6-10`, `11+` buckets; locked on over start; 10/3/0 scoring |
| **M5** | Fan Chat + Rate Limit + AI Mod | Done | Realtime WS chat, 5 msgs/10s limit (429), abuse blocked (422) |
| **M6** | AI Commentary & Ask the Match | Done | Non-blocking ball commentary; strictly grounded Q&A with refusal |
| **M7** | Mobile-first UI & Accessibility | Done | Responsive tabs/bottom nav, loading/empty/error states, ARIA live regions |
| **G1** | Redis Pub/Sub Multi-Instance Hub | Done | Optional `REDIS_URL` adapter in `wsHub.ts` with in-memory fallback |
| **G2** | AI Innings Summary (3 highlights) | Done | Generated and broadcast when each innings ends |
| **Bonus** | Wicket Push Notifications | Done | Web Notifications API toggle in header |
| **Bonus** | Offline Scorecard PWA | Done | `manifest.json`, Service Worker (`sw.js`), `localStorage` state cache |
| **Bonus** | Voice "Ask the Match" | Done | Web Speech API mic input in Ask Match tab |

## API Contract

- `GET /api/health` -> `{ "status": "ok" }`
- `POST /api/auth/signup` `{ email, password, name }` -> `{ "token", "user" }`
- `POST /api/auth/login` `{ email, password }` -> `{ "token", "user" }`
- `GET /api/matches` -> `{ "matches": [...] }`
- `GET /api/matches/:id/balls?since=<seq>` -> `{ "balls": [...] }`
- `WS /ws?matchId=<id>&since=<seq>` -> JSON `{ "type": "ball", "seq": ... }`
- `POST /api/matches/:id/predictions` `{ innings, over, bucket }`
- `GET /api/matches/:id/leaderboard`
- `POST /api/matches/:id/chat` `{ text }`
- `POST /api/matches/:id/ask` `{ question }` -> `{ "answer": "..." }`
- `POST /api/matches/:id/simulate` (Admin only)

## AI Usage Log

- **Ball Commentary (`generateBallCommentary`)**: Runs asynchronously after `recordBall` and `wsHub.broadcast`, using only the delivery's structured fields (`batsman`, `bowler`, `runsOffBat`, `extras`, `extraType`, `isWicket`) so it never blocks the `<1s` live feed. Falls back to `fallbackBallCommentary` if no LLM key is set or the API times out.
- **Chat Moderation (`moderateChatMessage`)**: Combines a fast deterministic profanity/slur/threat filter with optional LLM classification; returns HTTP `422` on abuse.
- **Ask the Match (`askTheMatch`)**: Aggregates exact stats from SQLite (`computeMatchState` + `getBallsForCycle`) into a verified JSON context, rejects out-of-scope questions (weather, toss, historical matches, future winners), and instructs the LLM to cite only numbers present in the JSON.
- **Innings Summary (`generateInningsSummary`)**: Produces a 1-sentence summary and 3 grounded highlights at the end of each innings.
