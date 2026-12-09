import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import Redis from 'ioredis';
import { Queue, QueueEvents } from 'bullmq';
import { pool } from '../src/db.js';
import { today } from '../src/dates.js';

// Use only with a deliberately seeded audit deployment. No existing user/readings are deleted.
const base = 'http://127.0.0.1:5000/api';
const redis = new Redis(process.env.REDIS_URL, { commandTimeout: 2000, maxRetriesPerRequest: 0 });
const connection = { host: 'redis', port: 6379 };
const queue = new Queue('daily-reminders', { connection });
const events = new QueueEvents('daily-reminders', { connection });
const ownedIds = [];
async function call(path, cookie, method = 'GET', body) {
  const response = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  return { status: response.status, body: response.status === 204 ? null : await response.json(), cookie: response.headers.get('set-cookie')?.split(';')[0] };
}
try {
  assert.equal((await call('/health')).body.cache, 'connected');
  const users = [];
  for (let i = 0; i < 2; i++) {
    const result = await call('/auth/register', null, 'POST', { name: `Synthetic Audit ${i}`, email: `audit-${randomUUID()}@sweety.example`, password: randomUUID() });
    assert.equal(result.status, 201); ownedIds.push(result.body.user.id); users.push({ ...result.body.user, cookie: result.cookie });
  }
  const [alice, bob] = users;
  const date = '2025-06-01';
  const first = await call('/readings', alice.cookie, 'POST', { date, slot: 'morning', value: 100 });
  const second = await call('/readings', bob.cookie, 'POST', { date, slot: 'morning', value: 300 });
  assert.equal(first.status, 201); assert.equal(second.status, 201);
  for (const [user, expected] of [[alice, 100], [bob, 300]]) {
    for (const [type, selected] of [['daily', date], ['month-to-date', date], ['monthly', '2025-07-15']]) {
      const path = `/reports/${type}?date=${selected}`;
      assert.equal((await call(path, user.cookie)).body.average, expected);
      assert.equal((await call(path, user.cookie)).body.average, expected);
      const { rows: [version] } = await pool.query('SELECT report_version FROM users WHERE id=$1', [user.id]);
      const key = `report:${user.id}:${version.report_version}:${type}:${selected}`;
      assert.equal(JSON.parse(await redis.get(key)).average, expected);
      assert.ok((await redis.ttl(key)) > 0 && (await redis.ttl(key)) <= 300);
    }
  }
  await call(`/readings/${first.body.reading.id}`, alice.cookie, 'PUT', { date, slot: 'morning', value: 150 });
  assert.equal((await call(`/reports/daily?date=${date}`, alice.cookie)).body.average, 150);
  assert.equal((await call(`/reports/daily?date=${date}`, bob.cookie)).body.average, 300);
  await call(`/readings/${first.body.reading.id}`, alice.cookie, 'DELETE');
  assert.equal((await call(`/reports/daily?date=${date}`, alice.cookie)).body.count, 0);

  const doctor = await call('/auth/login', null, 'POST', { email: process.env.DEMO_DOCTOR_EMAIL, password: process.env.DEMO_DOCTOR_PASSWORD });
  assert.equal(doctor.status, 200);
  const doctorPath = `/reports/daily?date=${date}&patientId=${bob.id}`;
  assert.equal((await call(doctorPath, doctor.cookie)).status, 403);
  await pool.query('INSERT INTO doctor_patients(doctor_id,patient_id) VALUES($1,$2)', [doctor.body.user.id, bob.id]);
  assert.equal((await call(doctorPath, doctor.cookie)).body.average, 300);
  await pool.query('DELETE FROM doctor_patients WHERE doctor_id=$1 AND patient_id=$2', [doctor.body.user.id, bob.id]);
  assert.equal((await call(doctorPath, doctor.cookie)).status, 403, 'Revocation must take effect even on a populated cache');
  assert.equal((await call('/readings', doctor.cookie, 'POST', { date, slot: 'morning', value: 100 })).status, 403);

  for (const slot of ['morning', 'after_breakfast', 'after_lunch']) assert.equal((await call('/readings', bob.cookie, 'POST', { date: today(), slot, value: 100 })).status, 201);
  const scheduler = await queue.getJobScheduler('daily-20-india');
  assert.equal(scheduler.pattern, '0 20 * * *'); assert.equal(scheduler.tz, 'Asia/Kolkata');
  assert.equal(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(scheduler.next)), '20:00');
  assert.equal((await queue.getJobSchedulers()).length, 1);
  await events.waitUntilReady();
  const job = await queue.add('check-readings', {}, { removeOnComplete: 50, removeOnFail: 50 });
  const result = await job.waitUntilFinished(events, 30000);
  assert.equal(result.reminders, 2, 'Only the zero-reading and three-reading patients should be reminded; exclude full-day demo and doctors');
  console.log(JSON.stringify({ result: 'passed', cache: 'three types, two isolated patients, TTL, create/edit/delete invalidation', doctor: 'assignment, cached revocation and write denial', reminders: result.reminders, zeroReadingPatient: alice.id, threeReadingPatient: bob.id, schedule: '20:00 Asia/Kolkata', schedulers: 1, jobId: job.id }));
} finally {
  if (ownedIds.length) await pool.query('DELETE FROM users WHERE id=ANY($1::uuid[])', [ownedIds]);
  redis.disconnect(); await events.close(); await queue.close(); await pool.end();
}
