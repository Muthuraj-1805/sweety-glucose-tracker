import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { app, slots } from '../src/app.js';
import { pool } from '../src/db.js';
import { migrate } from '../src/migrate.js';
import { today } from '../src/dates.js';

if (process.env.NODE_ENV !== 'test' || process.env.PGHOST !== 'postgres-test' || process.env.PGDATABASE !== 'sweety_test') {
  throw new Error('Tests require NODE_ENV=test, PGHOST=postgres-test and PGDATABASE=sweety_test');
}
let server, base, alice, bob, doctor, readingId;
const password = 'test-password-123';
const sample = { value: 100, date: '2025-08-10', slot: 'morning', notes: 'Test reading' };
async function request(path, { method = 'GET', body, cookie, headers = {} } = {}) {
  const response = await fetch(`${base}/api${path}`, { method, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}), ...headers }, ...(body === undefined ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) }) });
  return { status: response.status, body: response.status === 204 ? null : await response.json(), cookie: response.headers.get('set-cookie')?.split(';')[0], rawCookie: response.headers.get('set-cookie') };
}
const create = (body, cookie = alice.cookie) => request('/readings', { method: 'POST', cookie, body: { ...sample, ...body } });
const report = async (type, date, cookie = alice.cookie, patientId = '') => request(`/reports/${type}?date=${date}${patientId ? `&patientId=${patientId}` : ''}`, { cookie });
before(async () => {
  await migrate(); await migrate();
  await pool.query('TRUNCATE readings,doctor_patients,users CASCADE');
  server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => { if (server) await new Promise(resolve => server.close(resolve)); await pool.end(); });

test('health checks PostgreSQL connectivity', async () => {
  const result = await request('/health'); assert.equal(result.status, 200); assert.equal(result.body.database, 'connected');
});
test('registration validates input, hashes passwords with bcrypt, normalizes emails and prevents role escalation', async () => {
  assert.equal((await request('/auth/register', { method: 'POST', body: { name: '', email: 'bad', password: 'short' } })).status, 400);
  assert.equal((await request('/auth/register', { method: 'POST', body: { name: 'Hacker', email: 'hack@example.com', password, role: 'doctor' } })).status, 400);
  alice = await request('/auth/register', { method: 'POST', body: { name: 'Alice', email: 'ALICE@example.com', password } });
  assert.equal(alice.status, 201); assert.equal(alice.body.user.email, 'alice@example.com'); assert.equal(alice.body.user.role, 'patient');
  assert.equal(alice.body.user.password_hash, undefined); assert.match(alice.rawCookie, /HttpOnly/); assert.match(alice.rawCookie, /SameSite=Strict/);
  const stored = await pool.query('SELECT password_hash FROM users WHERE id=$1', [alice.body.user.id]);
  assert.notEqual(stored.rows[0].password_hash, password); assert.equal(await bcrypt.compare(password, stored.rows[0].password_hash), true);
  assert.equal((await request('/auth/register', { method: 'POST', body: { name: 'Alice', email: 'alice@example.com', password } })).status, 409);
  bob = await request('/auth/register', { method: 'POST', body: { name: 'Bob', email: 'bob@example.com', password } }); assert.equal(bob.status, 201);
});
test('login, identity, unauthorized access, expired/tampered JWTs and logout', async () => {
  for (const email of ['alice@example.com', 'missing@example.com']) assert.equal((await request('/auth/login', { method: 'POST', body: { email, password: 'wrong-password' } })).status, 401);
  const result = await request('/auth/login', { method: 'POST', body: { email: 'alice@example.com', password } });
  assert.equal(result.status, 200); alice.cookie = result.cookie;
  const claims = jwt.decode(alice.cookie.slice('session='.length));
  assert.equal(claims.exp - claims.iat, 86400);
  assert.equal((await request('/auth/me', { cookie: alice.cookie })).body.user.id, alice.body.user.id);
  for (const path of ['/readings', '/reports/daily', '/patients']) assert.equal((await request(path)).status, 401);
  assert.equal((await request('/readings', { cookie: 'session=invalid' })).status, 401);
  const expired = jwt.sign({ sub: alice.body.user.id }, process.env.JWT_SECRET, { expiresIn: -10, issuer: 'sweety', audience: 'sweety-web' });
  assert.equal((await request('/readings', { cookie: `session=${expired}` })).status, 401);
  const logout = await request('/auth/logout', { method: 'POST', cookie: alice.cookie });
  assert.equal(logout.status, 204); assert.match(logout.rawCookie, /Expires=Thu, 01 Jan 1970/);
  assert.equal((await request('/auth/me', { cookie: alice.cookie })).status, 401, 'Logout must revoke the copied JWT, not just clear its cookie');
  for (const cookie of [undefined, 'session=invalid', `session=${expired}`, alice.cookie]) {
    const cleared = await request('/auth/logout', { method: 'POST', cookie });
    assert.equal(cleared.status, 204); assert.match(cleared.rawCookie, /Expires=Thu, 01 Jan 1970/);
  }
  alice.cookie = (await request('/auth/login', { method: 'POST', body: { email: 'alice@example.com', password } })).cookie;
});

test('malformed signed claims, missing session version, wrong algorithm and SQL injection cannot bypass authentication', async () => {
  for (const payload of [{ sub: 'invalid-uuid', sv: 0 }, { sub: alice.body.user.id }, { sub: alice.body.user.id, sv: -1 }]) {
    const token = jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '1d', issuer: 'sweety', audience: 'sweety-web' });
    assert.equal((await request('/auth/me', { cookie: `session=${token}` })).status, 401);
  }
  const token = jwt.sign({ sub: alice.body.user.id, sv: 1 }, process.env.JWT_SECRET, { algorithm: 'HS384', issuer: 'sweety', audience: 'sweety-web' });
  assert.equal((await request('/auth/me', { cookie: `session=${token}` })).status, 401);
  const noExpiry = jwt.sign({ sub: alice.body.user.id, sv: 1 }, process.env.JWT_SECRET, { issuer: 'sweety', audience: 'sweety-web' });
  assert.equal((await request('/auth/me', { cookie: `session=${noExpiry}` })).status, 401);
  assert.equal((await request('/auth/login', { method: 'POST', body: { email: "' OR 1=1 --", password } })).status, 400);
  const note = "'); DROP TABLE users; -- <script>alert('xss')</script>";
  const created = await create({ date: '2025-08-20', notes: note });
  assert.equal(created.status, 201); assert.equal(created.body.reading.notes, note);
  assert.equal((await request('/auth/me', { cookie: alice.cookie })).status, 200);
});

test('India midnight, month and year boundaries define today independently of the host timezone', () => {
  for (const [instant, expected] of [
    ['2026-12-09T18:29:59Z', '2026-12-09'], ['2026-12-09T18:30:00Z', '2026-12-10'],
    ['2026-12-09T23:59:59Z', '2026-12-10'], ['2026-12-31T18:30:00Z', '2027-01-01'],
    ['2024-02-29T18:30:00Z', '2024-03-01'],
  ]) assert.equal(today(new Date(instant)), expected);
});

test('creation and editing around India midnight accept today and reject tomorrow', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2025-08-15T18:35:00Z') });
  const created = await create({ date: '2025-08-16' });
  assert.equal(created.status, 201, '00:05 IST must allow the new Indian calendar date');
  const edited = await request(`/readings/${created.body.reading.id}`, { method: 'PUT', cookie: alice.cookie, body: { ...sample, date: '2025-08-16', value: 140 } });
  assert.equal(edited.status, 200);
  assert.equal((await create({ date: '2025-08-17' })).body.error, 'Date cannot be in the future.');
  assert.equal((await request(`/readings/${created.body.reading.id}`, { method: 'PUT', cookie: alice.cookie, body: { ...sample, date: '2025-08-17' } })).body.error, 'Date cannot be in the future.');
  const { rows: [calendar] } = await pool.query("SELECT to_char('2025-08-15T18:35:00Z'::timestamptz AT TIME ZONE 'Asia/Kolkata','YYYY-MM-DD') AS date");
  assert.equal(calendar.date, '2025-08-16');
  const { rows: [definition] } = await pool.query("SELECT pg_get_functiondef('reject_future_reading()'::regprocedure) AS sql");
  assert.match(definition.sql, /Asia\/Kolkata/);
});

test('unusual JSON slots and unsupported calendar boundaries return validation errors, never 500', async () => {
  for (const slot of [{ toString: 'invalid' }, {}, [], true, 1]) assert.equal((await create({ slot })).status, 400);
  assert.equal((await create({ date: '0000-01-01' })).status, 400);
  for (const [type, date] of [['monthly', '0001-01-15'], ['daily', '9999-12-31'], ['daily', '0000-01-01']]) assert.equal((await report(type, date)).status, 400);
});
test('cross-origin writes and malformed JSON are rejected', async () => {
  assert.equal((await request('/readings', { method: 'POST', cookie: alice.cookie, body: sample, headers: { Origin: 'http://evil.example' } })).status, 403);
  assert.equal((await request('/readings', { method: 'POST', cookie: alice.cookie, body: '{broken' })).status, 400);
});
test('missing glucose values return the exact required message', async () => {
  for (const value of [undefined, null, '']) {
    const result = await create({ value }); assert.equal(result.status, 400); assert.equal(result.body.error, 'Please enter a glucose value.');
  }
});
test('decimals, wrong types, values below 40 and above 600 fail validation', async () => {
  for (const value of [39, 601, 100.1, 40.5, -1, '100', true]) {
    const result = await create({ value }); assert.equal(result.status, 400); assert.equal(result.body.error, 'Value must be between 40 and 600 mg/dl.');
  }
});
test('invalid dates, future dates, invalid slots, extra fields and long notes are rejected', async () => {
  for (const date of ['', 'invalid', '2025-02-30', '2025-13-01', '2025-02-29']) assert.equal((await create({ date })).status, 400);
  const future = await create({ date: '2999-01-01' }); assert.equal(future.status, 400); assert.equal(future.body.error, 'Date cannot be in the future.');
  for (const slot of ['', 'bedtime', 'toString', null]) assert.equal((await create({ slot })).status, 400);
  assert.equal((await create({ notes: 'x'.repeat(501) })).status, 400);
  assert.equal((await create({ user_id: bob.body.user.id })).status, 400);
});
test('boundary values 40 and 600 are accepted', async () => {
  assert.equal((await create({ date: '2025-08-01', value: 40 })).status, 201);
  assert.equal((await create({ date: '2025-08-01', value: 600, slot: 'after_dinner' })).status, 201);
});
test('reading creation, retrieval, update, filtering and page/limit pagination', async () => {
  const created = await create({}); assert.equal(created.status, 201); readingId = created.body.reading.id;
  assert.equal(created.body.reading.date, sample.date);
  assert.equal((await request(`/readings/${readingId}`, { cookie: alice.cookie })).body.reading.value, 100);
  const edited = await request(`/readings/${readingId}`, { method: 'PUT', cookie: alice.cookie, body: { ...sample, value: 120, notes: 'Updated' } });
  assert.equal(edited.status, 200); assert.equal(edited.body.reading.value, 120);
  const list = await request('/readings?from=2025-08-10&to=2025-08-10&page=1&limit=1', { cookie: alice.cookie });
  assert.equal(list.body.total, 1); assert.equal(list.body.readings[0].notes, 'Updated'); assert.equal(list.body.page, 1);
  assert.equal((await request('/readings?from=2025-08-10&to=2025-08-10&page=2&limit=1', { cookie: alice.cookie })).body.readings.length, 0);
  for (const query of ['limit=101', 'page=0', 'page=-1', 'from=2025-08-20&to=2025-08-01']) assert.equal((await request(`/readings?${query}`, { cookie: alice.cookie })).status, 400);
  assert.equal((await request('/readings/not-a-uuid', { cookie: alice.cookie })).status, 400);
});
test('duplicate time slots and maximum four daily readings return required messages', async () => {
  assert.equal((await create({ date: '2025-08-11', slot: 'after_lunch' })).status, 201);
  const duplicate = await create({ date: '2025-08-11', slot: 'after_lunch' });
  assert.equal(duplicate.status, 409); assert.equal(duplicate.body.error, 'You already have an After lunch reading for this date.');
  for (const slot of Object.keys(slots)) assert.equal((await create({ date: '2025-08-12', slot })).status, 201);
  const fifth = await create({ date: '2025-08-12' }); assert.equal(fifth.status, 409); assert.equal(fifth.body.error, 'You can add only 4 readings per day.');
  // A different user has their own four slots.
  assert.equal((await create({ date: '2025-08-12' }, bob.cookie)).status, 201);
});
test('editing preserves all rules, allows its own slot, and cannot move into occupied/full days', async () => {
  const entries = (await request('/readings?from=2025-08-12&to=2025-08-12', { cookie: alice.cookie })).body.readings;
  const current = entries[0];
  const put = body => request(`/readings/${current.id}`, { method: 'PUT', cookie: alice.cookie, body: { date: current.date, slot: current.slot, value: 150, ...body } });
  assert.equal((await put({})).status, 200);
  assert.equal((await put({ value: 40.5 })).status, 400);
  assert.equal((await put({ date: '2999-01-01' })).body.error, 'Date cannot be in the future.');
  assert.equal((await put({ slot: 'after_lunch' })).status, 409);
  const full = await request(`/readings/${readingId}`, { method: 'PUT', cookie: alice.cookie, body: { ...sample, date: '2025-08-12' } });
  assert.equal(full.status, 409); assert.equal(full.body.error, 'You can add only 4 readings per day.');
});
test('concurrent submissions cannot create duplicate slots or exceed four entries', async () => {
  const results = await Promise.all([...Object.keys(slots), 'morning'].map(slot => create({ date: '2025-08-13', slot })));
  assert.equal(results.filter(item => item.status === 201).length, 4); assert.equal(results.filter(item => item.status === 409).length, 1);
  assert.equal((await request('/readings?from=2025-08-13&to=2025-08-13', { cookie: alice.cookie })).body.total, 4);
});

test('simultaneous duplicate creates and competing edits admit exactly one winner', async () => {
  const duplicates = await Promise.all(Array.from({ length: 8 }, () => create({ date: '2025-08-21', slot: 'after_lunch' })));
  assert.equal(duplicates.filter(r => r.status === 201).length, 1);
  assert.equal(duplicates.filter(r => r.status === 409).length, 7);
  const left = await create({ date: '2025-08-22', slot: 'morning' });
  const right = await create({ date: '2025-08-22', slot: 'after_dinner' });
  const edits = await Promise.all([left, right].map(item => request(`/readings/${item.body.reading.id}`, { method: 'PUT', cookie: alice.cookie, body: { ...sample, date: '2025-08-22', slot: 'after_lunch' } })));
  assert.deepEqual(edits.map(r => r.status).sort(), [200, 409]);
});
test('cross-user retrieval, editing, deletion and reports are blocked', async () => {
  for (const method of ['GET', 'PUT', 'DELETE']) assert.equal((await request(`/readings/${readingId}`, { method, cookie: bob.cookie, ...(method === 'PUT' ? { body: sample } : {}) })).status, 404);
  assert.equal((await request('/readings?from=2025-08-10&to=2025-08-10', { cookie: bob.cookie })).body.total, 0);
  assert.equal((await report('daily', '2025-08-10', bob.cookie)).body.count, 0);
  assert.equal((await report('daily', '2025-08-10', bob.cookie, alice.body.user.id)).status, 403);
  assert.equal((await request(`/readings/${readingId}`, { cookie: alice.cookie })).body.reading.value, 120);
});
test('daily, month-to-date and previous month reports calculate required date ranges and one-decimal averages', async () => {
  for (const [value, date, slot] of [[60,'2025-09-01','morning'],[240,'2025-09-30','after_dinner'],[200,'2025-10-01','morning'],[100,'2025-10-15','morning'],[101,'2025-10-15','after_lunch'],[103,'2025-10-15','after_dinner'],[500,'2025-10-16','morning']]) assert.equal((await create({ value, date, slot })).status, 201);
  const daily = (await report('daily','2025-10-15')).body;
  assert.equal(daily.count,3); assert.equal(daily.average,101.3); assert.equal(daily.minimum,100); assert.equal(daily.maximum,103);
  assert.deepEqual(daily.readings.map(r => r.slot),['morning','after_lunch','after_dinner']); assert.equal(daily.readings.length,3);
  const mtd = (await report('month-to-date','2025-10-15')).body;
  assert.equal(mtd.start,'2025-10-01'); assert.equal(mtd.endExclusive,'2025-10-16'); assert.equal(mtd.count,4); assert.equal(mtd.average,126);
  const monthly = (await report('monthly','2025-10-15')).body;
  assert.equal(monthly.start,'2025-09-01'); assert.equal(monthly.endExclusive,'2025-10-01'); assert.equal(monthly.count,2); assert.equal(monthly.average,150); assert.equal(monthly.minimum,60); assert.equal(monthly.maximum,240);
  assert.equal((await report('weekly','2025-10-15')).status,400);
  assert.equal((await report('daily','2025-02-30')).status,400);
});
test('empty reports have null statistics, zero count and friendly consumable empty arrays', async () => {
  for (const type of ['daily','month-to-date','monthly']) {
    const result = (await report(type,'2023-05-15')).body;
    assert.equal(result.count,0); assert.equal(result.average,null); assert.equal(result.minimum,null); assert.equal(result.maximum,null); assert.deepEqual(result.readings,[]); assert.deepEqual(result.series,[]);
  }
});

test('average rounding includes halfway cases and editing enforces the complete input contract', async () => {
  for (const [index, slot] of Object.keys(slots).entries()) assert.equal((await create({ date: '2025-07-03', value: index === 3 ? 41 : 40, slot })).status, 201);
  assert.equal((await report('daily', '2025-07-03')).body.average, 40.3);
  const created = await create({ date: '2025-07-04' });
  const edit = changes => request(`/readings/${created.body.reading.id}`, { method: 'PUT', cookie: alice.cookie, body: { ...sample, date: '2025-07-04', ...changes } });
  for (const changes of [{ value: undefined }, { value: null }, { value: 39 }, { value: 601 }, { value: 40.1 }, { slot: 'bad' }, { slot: {} }, { date: '2025-02-30' }]) assert.equal((await edit(changes)).status, 400, JSON.stringify(changes));
  assert.equal((await edit({ value: 40 })).status, 200);
  assert.equal((await edit({ value: 600 })).status, 200);
});
test('previous month handles year boundaries, leap years, non-leap years and month-start selection', async () => {
  for (const [value,date] of [[40,'2024-12-01'],[600,'2024-12-31'],[50,'2024-02-01'],[100,'2024-02-29']]) assert.equal((await create({ value,date })).status,201);
  const year = (await report('monthly','2025-01-15')).body;
  assert.equal(year.start,'2024-12-01'); assert.equal(year.endExclusive,'2025-01-01'); assert.equal(year.count,2); assert.equal(year.average,320);
  const leap = (await report('monthly','2024-03-01')).body;
  assert.equal(leap.start,'2024-02-01'); assert.equal(leap.endExclusive,'2024-03-01'); assert.equal(leap.count,2); assert.equal(leap.average,75);
  assert.equal((await report('monthly','2025-03-31')).body.start,'2025-02-01');
  assert.equal((await report('month-to-date','2025-10-01')).body.count,1);
});
test('database constraints defend value, slot, future date and uniqueness independently of the API', async () => {
  const insert = (value,date,slot) => pool.query('INSERT INTO readings(user_id,value,reading_date,slot) VALUES($1,$2,$3,$4)',[alice.body.user.id,value,date,slot]);
  await assert.rejects(insert(39,'2025-08-19','morning'), { code:'23514' });
  await assert.rejects(insert(40.5,'2025-08-19','morning'), { code:'22P02' });
  await assert.rejects(insert(100,'2025-08-19','invalid'), { code:'23514' });
  await assert.rejects(insert(100,'2999-01-01','morning'), { code:'23514' });
  await assert.rejects(insert(100,'2025-08-10','morning'), { code:'23505' });
});
test('reading mutations atomically invalidate cached report versions and deletion updates reports', async () => {
  const version = async () => (await pool.query('SELECT report_version FROM users WHERE id=$1',[alice.body.user.id])).rows[0].report_version;
  const old = await version(); const created = await create({ date:'2025-03-01' }); assert.notEqual(await version(),old);
  assert.equal((await report('daily','2025-03-01')).body.average,100);
  await request(`/readings/${created.body.reading.id}`, { method:'PUT',cookie:alice.cookie,body:{ ...sample,value:200,date:'2025-03-01' } });
  assert.equal((await report('daily','2025-03-01')).body.average,200);
  assert.equal((await request(`/readings/${created.body.reading.id}`, { method:'DELETE',cookie:alice.cookie })).status,204);
  assert.equal((await report('daily','2025-03-01')).body.count,0);
  assert.equal((await request(`/readings/${created.body.reading.id}`, { cookie:alice.cookie })).status,404);
});
test('doctors can view only assigned patient reports and cannot manage readings', async () => {
  const hash = await bcrypt.hash(password,12);
  const { rows:[user] } = await pool.query('INSERT INTO users(name,email,password_hash,role) VALUES($1,$2,$3,$4) RETURNING id',['Doctor','testdoctor@example.com',hash,'doctor']);
  await pool.query('INSERT INTO doctor_patients(doctor_id,patient_id) VALUES($1,$2)',[user.id,alice.body.user.id]);
  doctor = await request('/auth/login',{ method:'POST',body:{ email:'testdoctor@example.com',password } }); assert.equal(doctor.body.user.role,'doctor');
  const patients = await request('/patients',{ cookie:doctor.cookie }); assert.deepEqual(patients.body.patients.map(p=>p.id),[alice.body.user.id]);
  assert.equal((await request('/patients',{ cookie:alice.cookie })).status,403);
  for (const type of ['daily','month-to-date','monthly']) assert.equal((await report(type,'2025-10-15',doctor.cookie,alice.body.user.id)).status,200);
  assert.equal((await report('daily','2025-10-15',doctor.cookie,bob.body.user.id)).status,403);
  assert.equal((await report('daily','2025-10-15',doctor.cookie)).status,400);
  for (const [path,method] of [['/readings','GET'],['/readings','POST'],[`/readings/${readingId}`,'GET'],[`/readings/${readingId}`,'PUT'],[`/readings/${readingId}`,'DELETE']]) assert.equal((await request(path,{ method,cookie:doctor.cookie,...(['POST','PUT'].includes(method)?{body:sample}:{}) })).status,403);
  await pool.query('DELETE FROM doctor_patients WHERE doctor_id=$1',[user.id]);
  assert.equal((await report('daily','2025-10-15',doctor.cookie,alice.body.user.id)).status,403);
});
test('seeding twice preserves demo counts and passwords and creates an assigned demo doctor', async () => {
  const run = promisify(execFile);
  await run(process.execPath,['src/seed.js']);
  const count = async () => (await pool.query('SELECT count(*)::int AS count FROM readings WHERE user_id=(SELECT id FROM users WHERE email=$1)',[process.env.DEMO_EMAIL])).rows[0].count;
  const initial = await count(); assert.equal(initial,180);
  const firstHash = (await pool.query('SELECT password_hash FROM users WHERE email=$1',[process.env.DEMO_EMAIL])).rows[0].password_hash;
  await run(process.execPath,['src/seed.js']); assert.equal(await count(),initial);
  assert.equal((await pool.query('SELECT password_hash FROM users WHERE email=$1',[process.env.DEMO_EMAIL])).rows[0].password_hash,firstHash);
  const demoDoctor = await request('/auth/login',{method:'POST',body:{email:process.env.DEMO_DOCTOR_EMAIL,password:process.env.DEMO_DOCTOR_PASSWORD}});
  assert.equal(demoDoctor.status,200); assert.equal((await request('/patients',{cookie:demoDoctor.cookie})).body.patients.length,1);
});
