import { app } from './app.js';
import { pool } from './db.js';
import { redis } from './cache.js';
const server = app.listen(Number(process.env.PORT ?? 5000), '0.0.0.0', () => console.log('Sweety API listening on port', process.env.PORT ?? 5000));
let stopping = false;
async function shutdown() {
  if (stopping) return; stopping = true;
  const force = setTimeout(() => process.exit(1), 10000).unref();
  server.close(async () => {
    await pool.end(); redis?.disconnect(); clearTimeout(force); process.exit(0);
  });
  server.closeIdleConnections();
}
process.on('SIGTERM', shutdown); process.on('SIGINT', shutdown);
