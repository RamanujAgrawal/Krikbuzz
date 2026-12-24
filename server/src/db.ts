import { createClient, type Client } from '@libsql/client';
import bcrypt from 'bcryptjs';

let client: Client | null = null;

export function getDb(): Client {
  if (!client) {
    const url = process.env.DATABASE_URL || 'file:krikbuzz.db';
    client = createClient({ url });
  }
  return client;
}

export function setDbForTest(testClient: Client): void {
  client = testClient;
}

export async function initDb(): Promise<void> {
  const db = getDb();

  await db.executeMultiple(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'fan' CHECK (role IN ('fan', 'admin')),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS matches (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      team_a TEXT NOT NULL,
      team_b TEXT NOT NULL,
      team_a_short TEXT NOT NULL,
      team_b_short TEXT NOT NULL,
      format TEXT NOT NULL DEFAULT 'T20',
      overs_limit INTEGER NOT NULL DEFAULT 20,
      status TEXT NOT NULL DEFAULT 'live',
      current_innings INTEGER NOT NULL DEFAULT 1,
      cycle INTEGER NOT NULL DEFAULT 1,
      batting_team TEXT NOT NULL,
      bowling_team TEXT NOT NULL,
      venue TEXT NOT NULL,
      source TEXT NOT NULL DEFAULT 'simulator',
      external_id TEXT,
      last_synced_at TEXT,
      last_provider_event_id TEXT,
      last_seq INTEGER NOT NULL DEFAULT 0,
      provider_status TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS balls (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      match_id TEXT NOT NULL,
      cycle INTEGER NOT NULL DEFAULT 1,
      seq INTEGER NOT NULL,
      external_event_id TEXT,
      innings INTEGER NOT NULL,
      over_num INTEGER NOT NULL,
      ball_in_over INTEGER NOT NULL,
      is_legal INTEGER NOT NULL DEFAULT 1,
      batsman TEXT NOT NULL,
      non_striker TEXT NOT NULL,
      bowler TEXT NOT NULL,
      runs_off_bat INTEGER NOT NULL DEFAULT 0,
      extras INTEGER NOT NULL DEFAULT 0,
      extra_type TEXT,
      is_wicket INTEGER NOT NULL DEFAULT 0,
      wicket_type TEXT,
      dismissed_player TEXT,
      commentary TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      UNIQUE(match_id, seq)
    );

    CREATE INDEX IF NOT EXISTS idx_balls_match_seq ON balls(match_id, seq);

    CREATE TABLE IF NOT EXISTS predictions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      match_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      user_name TEXT NOT NULL,
      innings INTEGER NOT NULL,
      over_num INTEGER NOT NULL,
      bucket TEXT NOT NULL CHECK (bucket IN ('0-5', '6-10', '11+')),
      points INTEGER,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL,
      UNIQUE(match_id, user_id, innings, over_num)
    );

    CREATE INDEX IF NOT EXISTS idx_predictions_match ON predictions(match_id, innings, over_num);

    CREATE TABLE IF NOT EXISTS chat_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      match_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      user_name TEXT NOT NULL,
      text TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_chat_match ON chat_messages(match_id, id);

    CREATE TABLE IF NOT EXISTS innings_summaries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      match_id TEXT NOT NULL,
      innings INTEGER NOT NULL,
      summary TEXT NOT NULL,
      highlights_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(match_id, innings)
    );
  `);

  await runMigrations(db);
  await seedDefaults(db);
}

async function ensureColumn(
  db: Client,
  table: string,
  column: string,
  definition: string
): Promise<void> {
  const info = await db.execute(`PRAGMA table_info(${table})`);
  const exists = info.rows.some((r) => String(r.name) === column);
  if (!exists) {
    await db.execute(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

async function runMigrations(db: Client): Promise<void> {
  await ensureColumn(db, 'matches', 'source', "TEXT NOT NULL DEFAULT 'simulator'");
  await ensureColumn(db, 'matches', 'external_id', 'TEXT');
  await ensureColumn(db, 'matches', 'last_synced_at', 'TEXT');
  await ensureColumn(db, 'matches', 'last_provider_event_id', 'TEXT');
  await ensureColumn(db, 'matches', 'last_seq', 'INTEGER NOT NULL DEFAULT 0');
  await ensureColumn(db, 'matches', 'provider_status', 'TEXT');
  await ensureColumn(db, 'balls', 'external_event_id', 'TEXT');

  await db.executeMultiple(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_matches_source_external
      ON matches(source, external_id) WHERE external_id IS NOT NULL;
    CREATE UNIQUE INDEX IF NOT EXISTS idx_balls_match_external_event
      ON balls(match_id, external_event_id) WHERE external_event_id IS NOT NULL;
  `);
}

async function seedDefaults(db: Client): Promise<void> {
  const now = new Date().toISOString();

  // Seed demo admin and fan users if not present
  const adminHash = await bcrypt.hash('admin123', 10);
  const fanHash = await bcrypt.hash('fan123', 10);

  await db.execute({
    sql: `INSERT OR IGNORE INTO users (id, email, password_hash, name, role, created_at)
          VALUES (?, ?, ?, ?, 'admin', ?)`,
    args: ['user-admin-1', 'admin@krikbuzz.live', adminHash, 'Match Referee', now],
  });

  await db.execute({
    sql: `INSERT OR IGNORE INTO users (id, email, password_hash, name, role, created_at)
          VALUES (?, ?, ?, ?, 'fan', ?)`,
    args: ['user-fan-1', 'fan@krikbuzz.live', fanHash, 'Aarav Sharma', now],
  });

  // Seed always-live demo match with id 'demo'
  await db.execute({
    sql: `INSERT OR IGNORE INTO matches
          (id, title, team_a, team_b, team_a_short, team_b_short, format, overs_limit, status, current_innings, cycle, batting_team, bowling_team, venue, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      'demo',
      'India vs Australia — T20I Clash',
      'India',
      'Australia',
      'IND',
      'AUS',
      'T20',
      5,
      'live',
      1,
      1,
      'India',
      'Australia',
      'Wankhede Stadium, Mumbai',
      now,
    ],
  });
}
