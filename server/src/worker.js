import { Queue, Worker } from 'bullmq';
import { pool } from './db.js';
const url = new URL(process.env.REDIS_URL ?? 'redis://redis:6379');
const connection = { host: url.hostname, port: Number(url.port || 6379), maxRetriesPerRequest: null };
const queue = new Queue('daily-reminders', { connection });
queue.on('error', error => console.error('Reminder queue:', error.message));
const worker = new Worker('daily-reminders', async () => {
  const { rows } = await pool.query(`SELECT u.id,count(r.id)::int AS count FROM users u LEFT JOIN readings r ON r.user_id=u.id AND r.reading_date=(now() AT TIME ZONE 'Asia/Kolkata')::date WHERE u.role='patient' GROUP BY u.id HAVING count(r.id)<4`);
  for (const user of rows) console.log(JSON.stringify({ event: 'daily-reminder', userId: user.id, count: user.count, message: 'Reminder: you have logged fewer than four readings today (Asia/Kolkata).' }));
  return { reminders: rows.length };
}, { connection });
worker.on('error', error => console.error('Reminder worker:', error.message));
worker.on('failed', (job, error) => console.error('Reminder job failed', job?.id, error.message));
worker.on('completed', (job, result) => console.log('Reminder job completed', job.id, result));
await queue.removeJobScheduler('daily-20-utc');
await queue.upsertJobScheduler('daily-20-india', { pattern: '0 20 * * *', tz: 'Asia/Kolkata' }, { name: 'check-readings', data: {}, opts: { removeOnComplete: 50, removeOnFail: 50 } });
if (process.env.REMINDER_RUN_ONCE === 'true') await queue.add('check-readings', {}, { removeOnComplete: 50, removeOnFail: 50 });
console.log('Daily reminder worker ready (20:00 Asia/Kolkata)');
let stopping = false;
async function shutdown() {
  if (stopping) return; stopping = true;
  setTimeout(() => process.exit(1), 10000).unref();
  await worker.close(); await queue.close(); await pool.end(); process.exit(0);
}
process.on('SIGTERM', shutdown); process.on('SIGINT', shutdown);
