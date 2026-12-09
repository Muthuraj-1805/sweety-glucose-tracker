import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { app } from '../src/app.js';
import { pool } from '../src/db.js';
import { migrate } from '../src/migrate.js';

// Refuse all destructive setup unless BOTH host and database are the dedicated test service.
if (process.env.NODE_ENV !== 'test' || process.env.PGHOST !== 'postgres-test' || process.env.PGDATABASE !== 'sweety_test') {
  throw new Error('Tests require NODE_ENV=test, PGHOST=postgres-test and PGDATABASE=sweety_test');
}
let server, base, alice, bob, readingId;
const sample = { value: 100, measuredAt: '2025-01-15T08:00:00Z', context: 'fasting', notes: 'Test reading' };
async function request(path, { method = 'GET', body, cookie, headers = {} } = {}) {
  const response = await fetch(`${base}/api${path}`, { method, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}), ...headers }, ...(body === undefined ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) }) });
  return { status: response.status, body: response.status === 204 ? null : await response.json(), cookie: response.headers.get('set-cookie')?.split(';')[0], rawCookie: response.headers.get('set-cookie') };
}
before(async () => {
  await migrate(); await migrate();
  await pool.query('TRUNCATE readings,users CASCADE');
  server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => { if (server) await new Promise(resolve => server.close(resolve)); await pool.end(); });
test('health checks database connectivity', async () => {
  const result = await request('/health'); assert.equal(result.status, 200); assert.equal(result.body.database, 'connected');
});
test('registration validates, normalizes email and never exposes password hashes', async () => {
  assert.equal((await request('/auth/register', { method: 'POST', body: { name: '', email: 'bad', password: 'short' } })).status, 400);
  alice = await request('/auth/register', { method: 'POST', body: { name: 'Alice', email: 'ALICE@example.com', password: 'test-password-123' } });
  assert.equal(alice.status, 201); assert.equal(alice.body.user.email, 'alice@example.com');
  assert.equal(alice.body.user.password_hash, undefined); assert.match(alice.rawCookie, /HttpOnly/); assert.match(alice.rawCookie, /SameSite=Strict/);
  const stored = await pool.query('SELECT password_hash FROM users WHERE id=$1', [alice.body.user.id]);
  assert.notEqual(stored.rows[0].password_hash, 'test-password-123');
  assert.equal((await request('/auth/register', { method: 'POST', body: { name: 'Alice', email: 'alice@example.com', password: 'test-password-123' } })).status, 409);
  bob = await request('/auth/register', { method: 'POST', body: { name: 'Bob', email: 'bob@example.com', password: 'test-password-456' } });
  assert.equal(bob.status, 201);
});
test('login, identity, invalid credentials, expired and tampered tokens, logout', async () => {
  assert.equal((await request('/auth/login', { method: 'POST', body: { email: 'alice@example.com', password: 'wrong-password' } })).status, 401);
  assert.equal((await request('/auth/login', { method: 'POST', body: { email: 'missing@example.com', password: 'wrong-password' } })).status, 401);
  const result = await request('/auth/login', { method: 'POST', body: { email: 'alice@example.com', password: 'test-password-123' } });
  assert.equal(result.status, 200); alice.cookie = result.cookie;
  assert.equal((await request('/auth/me', { cookie: alice.cookie })).body.user.id, alice.body.user.id);
  assert.equal((await request('/readings')).status, 401);
  assert.equal((await request('/readings', { cookie: 'session=invalid' })).status, 401);
  const expired = jwt.sign({ sub: alice.body.user.id }, process.env.JWT_SECRET, { expiresIn: -10, issuer: 'sweety', audience: 'sweety-web' });
  assert.equal((await request('/readings', { cookie: `session=${expired}` })).status, 401);
  const logout = await request('/auth/logout', { method: 'POST', cookie: alice.cookie });
  assert.equal(logout.status, 204); assert.match(logout.rawCookie, /Expires=Thu, 01 Jan 1970/);
});
test('rejects cross-origin writes, malformed JSON and invalid reading values', async () => {
  assert.equal((await request('/readings', { method: 'POST', cookie: alice.cookie, body: sample, headers: { Origin: 'http://evil.example' } })).status, 403);
  assert.equal((await request('/readings', { method: 'POST', cookie: alice.cookie, body: '{broken' })).status, 400);
  for (const changes of [{ value: 0 }, { value: 601 }, { value: '100' }, { value: 100.123 }, { context: 'wrong' }, { measuredAt: 'invalid' }, { measuredAt: '2999-01-01T00:00:00Z' }, { notes: 'x'.repeat(501) }, { user_id: bob.body.user.id }]) {
    const result = await request('/readings', { method: 'POST', cookie: alice.cookie, body: { ...sample, ...changes } });
    assert.equal(result.status, 400, JSON.stringify(changes));
  }
});
test('create, retrieve, edit, list and paginate readings', async () => {
  const created = await request('/readings', { method: 'POST', cookie: alice.cookie, body: sample });
  assert.equal(created.status, 201); readingId = created.body.reading.id;
  assert.equal((await request(`/readings/${readingId}`, { cookie: alice.cookie })).body.reading.value, 100);
  const edited = await request(`/readings/${readingId}`, { method: 'PUT', cookie: alice.cookie, body: { ...sample, value: 120, notes: 'Updated' } });
  assert.equal(edited.status, 200); assert.equal(edited.body.reading.value, 120);
  const list = await request('/readings?from=2025-01-15&to=2025-01-15&limit=1&offset=0', { cookie: alice.cookie });
  assert.equal(list.body.total, 1); assert.equal(list.body.readings[0].notes, 'Updated');
  assert.equal((await request('/readings?offset=1', { cookie: alice.cookie })).body.readings.length, 0);
  assert.equal((await request('/readings?limit=101', { cookie: alice.cookie })).status, 400);
  assert.equal((await request('/readings?from=2025-01-20&to=2025-01-01', { cookie: alice.cookie })).status, 400);
  assert.equal((await request('/readings/not-a-uuid', { cookie: alice.cookie })).status, 400);
});
test('cross-user access cannot retrieve, edit, delete, list or report another user’s readings', async () => {
  for (const method of ['GET', 'PUT', 'DELETE']) {
    const result = await request(`/readings/${readingId}`, { method, cookie: bob.cookie, ...(method === 'PUT' ? { body: sample } : {}) });
    assert.equal(result.status, 404);
  }
  assert.equal((await request('/readings', { cookie: bob.cookie })).body.total, 0);
  assert.equal((await request('/reports/monthly?date=2025-01-15', { cookie: bob.cookie })).body.count, 0);
  assert.equal((await request(`/readings/${readingId}`, { cookie: alice.cookie })).body.reading.value, 120);
});
test('daily, weekly and monthly reports calculate exact averages and UTC calendar boundaries', async () => {
  for (const [value, measuredAt] of [[180,'2025-01-15T23:59:59Z'], [90,'2025-01-13T00:00:00Z'], [210,'2025-01-19T23:59:59Z'], [300,'2025-01-20T00:00:00Z'], [60,'2025-01-01T00:00:00Z'], [400,'2025-02-01T00:00:00Z']]) {
    assert.equal((await request('/readings', { method: 'POST', cookie: alice.cookie, body: { ...sample, value, measuredAt } })).status, 201);
  }
  const daily = (await request('/reports/daily?date=2025-01-15', { cookie: alice.cookie })).body;
  assert.equal(daily.count, 2); assert.equal(daily.average, 150); assert.equal(daily.minimum, 120); assert.equal(daily.maximum, 180);
  const weekly = (await request('/reports/weekly?date=2025-01-15', { cookie: alice.cookie })).body;
  assert.equal(weekly.count, 4); assert.equal(weekly.average, 150); assert.equal(weekly.start, '2025-01-13T00:00:00.000Z'); assert.equal(weekly.endExclusive, '2025-01-20T00:00:00.000Z');
  assert.equal(weekly.series.length, 3);
  const monthly = (await request('/reports/monthly?date=2025-01-15', { cookie: alice.cookie })).body;
  assert.equal(monthly.count, 6); assert.equal(monthly.average, 160); assert.equal(monthly.minimum, 60); assert.equal(monthly.maximum, 300);
  assert.equal(monthly.endExclusive, '2025-02-01T00:00:00.000Z');
  assert.equal((await request('/reports/yearly', { cookie: alice.cookie })).status, 400);
  assert.equal((await request('/reports/daily?date=2025-02-30', { cookie: alice.cookie })).status, 400);
});
test('empty reports have zero count and null statistics; leap years and month rollover', async () => {
  const result = (await request('/reports/daily?date=2024-02-29', { cookie: alice.cookie })).body;
  assert.equal(result.count, 0); assert.equal(result.average, null); assert.deepEqual(result.series, []);
  assert.equal((await request('/reports/monthly?date=2024-02-29', { cookie: alice.cookie })).body.endExclusive, '2024-03-01T00:00:00.000Z');
});
test('every mutation invalidates report versions atomically and updates statistics', async () => {
  const version = async () => (await pool.query('SELECT report_version FROM users WHERE id=$1', [alice.body.user.id])).rows[0].report_version;
  const beforeVersion = await version();
  const created = await request('/readings', { method: 'POST', cookie: alice.cookie, body: { ...sample, measuredAt: '2025-03-01T00:00:00Z' } });
  assert.notEqual(await version(), beforeVersion);
  const path = '/reports/daily?date=2025-03-01';
  assert.equal((await request(path, { cookie: alice.cookie })).body.average, 100);
  await request(`/readings/${created.body.reading.id}`, { method: 'PUT', cookie: alice.cookie, body: { ...sample, value: 200, measuredAt: '2025-03-01T00:00:00Z' } });
  assert.equal((await request(path, { cookie: alice.cookie })).body.average, 200);
  assert.equal((await request(`/readings/${created.body.reading.id}`, { method: 'DELETE', cookie: alice.cookie })).status, 204);
  assert.equal((await request(path, { cookie: alice.cookie })).body.count, 0);
  assert.equal((await request(`/readings/${created.body.reading.id}`, { cookie: alice.cookie })).status, 404);
});
