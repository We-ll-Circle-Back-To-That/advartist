import app from './app.js';
import config from './config/index.js';

import { getDb, closeDb } from './db.js'; // add this with your other imports

const server = app.listen(config.port, async () => {
  console.log(`Advartist API listening on port ${config.port} (${config.env})`);
  const healthy = await getDb().isHealthy();
  console.log(
    healthy ? 'Database connection OK' : 'WARNING: database not reachable',
  );
});

async function shutdown() {
  // Force exit after 3 seconds if connections are still hanging around
  setTimeout(() => process.exit(1), 3000).unref();
  server.closeIdleConnections();
  server.close(async () => {
    await closeDb();
    process.exit(0);
  });
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
