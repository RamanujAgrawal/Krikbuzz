# Krikbuzz Live — Architecture

## System Diagram

```mermaid
flowchart LR
  Client["Mobile/Web PWA (React + SW)"] -->|REST /api/*| API["Express API"]
  Client <-->|WS /ws?matchId=demo&since=seq| Hub["WebSocket Hub"]
  Sim["Demo Ball Simulator (<=2.5s loop)"] -->|recordBall| Engine["Match Engine"]
  API --> Engine
  Engine --> DB[("SQLite / LibSQL")]
  Engine -->|non-blocking| AI["AI Service (Gemini/Groq/OpenRouter + Fallback)"]
  Hub <-->|Optional G1 Pub/Sub| Redis[("Redis Pub/Sub")]
```

## Data Model

- **`users`**: `id`, `email` (unique), `password_hash`, `name`, `role` (`'fan' | 'admin'`), `created_at`.
- **`matches`**: `id` (`'demo'`), `title`, `team_a`, `team_b`, `format`, `overs_limit`, `status`, `current_innings`, `cycle`, `batting_team`, `bowling_team`, `venue`.
- **`balls`**: `id`, `match_id`, `cycle`, `seq` (unique per match, strictly increasing), `innings`, `over_num`, `ball_in_over`, `is_legal`, `batsman`, `non_striker`, `bowler`, `runs_off_bat`, `extras`, `extra_type`, `is_wicket`, `wicket_type`, `dismissed_player`, `commentary`, `created_at`.
- **`predictions`**: `id`, `match_id`, `user_id`, `user_name`, `innings`, `over_num`, `bucket` (`'0-5' | '6-10' | '11+'`), `points`, `status`, unique on `(match_id, user_id, innings, over_num)`.
- **`chat_messages`**: `id`, `match_id`, `user_id`, `user_name`, `text`, `created_at`.
- **`innings_summaries`**: `id`, `match_id`, `innings`, `summary`, `highlights_json`, `created_at`.

## Key Design Decisions & Walkthrough Answers

### 1. How a reconnecting fan gets missed balls without gaps or duplicates
Each delivery is persisted with a monotonically increasing integer `seq` per match (`UNIQUE(match_id, seq)`). When a client reconnects to `/ws?matchId=<id>&since=<lastSeq>`, the WebSocket hub:
1. Sets `replaying = true` and `lastSentSeq = since` on that connection's state.
2. Queries `SELECT * FROM balls WHERE match_id = ? AND seq > ? ORDER BY seq ASC` and streams missed balls in order.
3. Any live ball broadcast while the DB query is in flight is buffered in `pendingLive` rather than dropped or sent out of order.
4. Once replay finishes, `pendingLive` is sorted by `seq`, deduplicated against `lastSentSeq`, flushed, and `replaying` is set to `false`.
5. Note: When the `demo` match completes 2 innings and loops, `matches.cycle` increments while `balls.seq` continues increasing monotonically, so `since=<seq>` always works cleanly.

### 2. How we stop the AI from inventing stats
`askTheMatch` never lets the LLM query raw text or rely on pretraining memory:
- The server computes exact, deterministic aggregates from SQLite (`runs`, `wickets`, `overs`, `runRate`, `batters`, `bowlers`, `topScorer`, `topWicketTaker`, `fours`, `sixes`, `extras`, `lastBall`).
- Out-of-scope topics (weather, pitch, toss, future winners, historical tournaments) are rejected up front.
- The LLM prompt receives only the verified JSON snapshot with strict instructions to never invent or extrapolate numbers, and a deterministic fallback handles queries when no LLM key is configured.

### 3. Trade-offs & what breaks first at 100,000 fans
- **What breaks first**:
  1. **Single-process WebSocket fan-out & file-descriptor limits**: Serializing JSON and calling `ws.send()` 100,000 times on one Node.js event loop will saturate CPU and hit OS socket/memory limits.
  2. **Replay storm on reconnect**: If 100k fans reconnect simultaneously after a brief drop, 100k `SELECT ... FROM balls` queries hit SQLite at once.
  3. **In-memory rate limiting**: `chatRateWindows` is process-local and won't coordinate across instances.
- **How to scale it**:
  - Run multiple stateless WS/API nodes behind a load balancer using the **Redis Pub/Sub** adapter already wired in `wsHub.ts` (`REDIS_URL`).
  - Pre-serialize each ball payload once per node instead of per client.
  - Move from SQLite to Postgres (with read replicas) + cache the last N balls per match in Redis so reconnect replays serve from memory instead of hitting the primary DB.
  - Move chat rate limiting to Redis (`INCR` + `EXPIRE`).
