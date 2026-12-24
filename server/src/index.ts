import 'dotenv/config';
import http from 'http';
import { initDb } from './db.js';
import { createApp } from './app.js';
import { wsHub } from './wsHub.js';
import { startDemoSimulator } from './simulator.js';
import { matchIngestionService } from './services/MatchIngestionService.js';

const PORT = parseInt(process.env.PORT || '3000', 10);
const SIMULATOR_INTERVAL_MS = parseInt(process.env.SIMULATOR_INTERVAL_MS || '2500', 10);
const SPORTMONKS_SYNC_INTERVAL_MS = parseInt(process.env.SPORTMONKS_SYNC_INTERVAL_MS || '15000', 10);

async function main() {
  await initDb();
  const app = createApp();
  const server = http.createServer(app);
  await wsHub.init(server);

  server.listen(PORT, () => {
    console.log(`Krikbuzz Live server listening on http://localhost:${PORT}`);
    startDemoSimulator(SIMULATOR_INTERVAL_MS);
    matchIngestionService.startPolling(SPORTMONKS_SYNC_INTERVAL_MS);
  });
}

main().catch((err) => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});
