import Redis from 'ioredis';
// Cache keys contain the database version, so a failed invalidation cannot serve stale reports.
export const redis = process.env.REDIS_ENABLED === 'true' ? new Redis(process.env.REDIS_URL, {
  lazyConnect: true, enableOfflineQueue: false, maxRetriesPerRequest: 0,
  connectTimeout: 500, commandTimeout: 750, retryStrategy: () => 2000,
}) : null;
if (redis) {
  let lastLog = 0;
  redis.on('error', error => {
    if (Date.now() - lastLog > 30000) { console.warn('Redis unavailable; using PostgreSQL:', error.message); lastLog = Date.now(); }
  });
  redis.connect().catch(() => {});
}
export async function cached(key, compute) {
  if (redis?.status === 'ready') {
    try { const value = await redis.get(key); if (value) return JSON.parse(value); } catch { /* fall back */ }
  }
  const result = await compute();
  if (redis?.status === 'ready') { try { await redis.set(key, JSON.stringify(result), 'EX', 300); } catch { /* optional */ } }
  return result;
}
