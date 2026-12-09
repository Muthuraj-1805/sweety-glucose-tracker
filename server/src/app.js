import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { rateLimit } from 'express-rate-limit';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { pool } from './db.js';
import { cached, redis } from './cache.js';
import { today } from './dates.js';

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) throw new Error('JWT_SECRET must contain at least 32 characters');
export const app = express();
app.disable('x-powered-by');
app.use(helmet(), express.json({ limit: '16kb' }), cookieParser());
app.use((req, res, next) => {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && req.headers.origin && req.headers.origin !== process.env.APP_ORIGIN) return res.status(403).json({ error: 'Origin not allowed' });
  next();
});
app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', database: 'connected', cache: redis?.status === 'ready' ? 'connected' : 'disabled-or-unavailable' });
  } catch { res.status(503).json({ status: 'unhealthy', database: 'unavailable' }); }
});
const cookieOptions = { httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production', path: '/api', maxAge: 86400000 };
const credentials = z.object({ email: z.string().trim().toLowerCase().pipe(z.email().max(254)), password: z.string().min(10).max(72).refine(v => Buffer.byteLength(v, 'utf8') <= 72, 'Password must be at most 72 bytes') });
const registration = credentials.extend({ name: z.string().trim().min(1).max(100) }).strict();
const publicUser = user => ({ id: user.id, name: user.name, email: user.email, role: user.role });
const loginLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: process.env.NODE_ENV === 'test' ? 500 : 50, standardHeaders: 'draft-8', legacyHeaders: false, message: { error: 'Too many authentication attempts. Try again later.' } });
function issueSession(res, user) { res.cookie('session', jwt.sign({ sub: user.id, sv: user.session_version }, process.env.JWT_SECRET, { expiresIn: '1d', issuer: 'sweety', audience: 'sweety-web' }), cookieOptions); }
app.post('/api/auth/register', loginLimit, async (req, res) => {
  const data = registration.parse(req.body);
  const hash = await bcrypt.hash(data.password, 12);
  try {
    const { rows: [user] } = await pool.query('INSERT INTO users(name,email,password_hash) VALUES($1,$2,$3) RETURNING id,name,email,role,session_version', [data.name, data.email, hash]);
    issueSession(res, user); res.status(201).json({ user: publicUser(user) });
  } catch (error) { if (error.code === '23505') return res.status(409).json({ error: 'Email is already registered' }); throw error; }
});
const dummyHash = await bcrypt.hash('synthetic-dummy-password', 12);
app.post('/api/auth/login', loginLimit, async (req, res) => {
  const data = credentials.parse(req.body);
  const { rows: [user] } = await pool.query('SELECT * FROM users WHERE email=$1', [data.email]);
  const valid = await bcrypt.compare(data.password, user?.password_hash ?? dummyHash);
  if (!user || !valid) return res.status(401).json({ error: 'Invalid email or password' });
  issueSession(res, user); res.json({ user: publicUser(user) });
});
function sessionClaims(req) {
  try {
    const claims = jwt.verify(req.cookies.session, process.env.JWT_SECRET, { issuer: 'sweety', audience: 'sweety-web', algorithms: ['HS256'] });
    return claims && typeof claims === 'object' && z.uuid().safeParse(claims.sub).success && Number.isInteger(claims.sv) && claims.sv >= 0
      && Number.isInteger(claims.iat) && Number.isInteger(claims.exp) && claims.exp > claims.iat && claims.exp - claims.iat <= 86400 ? claims : null;
  } catch { return null; }
}
// Idempotent even for expired/missing cookies; only a current signed session can revoke tokens.
app.post('/api/auth/logout', async (req, res) => {
  const claims = sessionClaims(req);
  if (claims) await pool.query('UPDATE users SET session_version=session_version+1 WHERE id=$1 AND session_version=$2', [claims.sub, claims.sv]);
  res.clearCookie('session', { httpOnly: true, sameSite: 'strict', secure: cookieOptions.secure, path: '/api' }); res.status(204).end();
});
app.use('/api', async (req, res, next) => {
  const claims = sessionClaims(req);
  if (!claims) return res.status(401).json({ error: 'Please sign in' });
  const { rows: [user] } = await pool.query('SELECT id,name,email,role,session_version FROM users WHERE id=$1', [claims.sub]);
  if (!user || user.session_version !== claims.sv) return res.status(401).json({ error: 'Please sign in' });
  req.user = publicUser(user); next();
});
app.get('/api/auth/me', (req, res) => res.json({ user: req.user }));
const patientOnly = (req, res, next) => req.user.role === 'patient' ? next() : res.status(403).json({ error: 'Doctors can view assigned patient reports only.' });
const doctorOnly = (req, res, next) => req.user.role === 'doctor' ? next() : res.status(403).json({ error: 'Doctor access required.' });
app.get('/api/patients', doctorOnly, async (req, res) => {
  const { rows } = await pool.query('SELECT u.id,u.name FROM doctor_patients a JOIN users u ON u.id=a.patient_id WHERE a.doctor_id=$1 AND u.role=\'patient\' ORDER BY u.name,u.id', [req.user.id]);
  res.json({ patients: rows });
});
class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }
const uuid = z.uuid();
const calendarDate = z.iso.date().refine(value => !value.startsWith('0000-'), 'Please enter a valid date.');
export const slots = { morning: 'Morning (fasting)', after_breakfast: 'After breakfast', after_lunch: 'After lunch', after_dinner: 'After dinner' };
function validateReading(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body) || body.value === undefined || body.value === null || body.value === '') throw new HttpError(400, 'Please enter a glucose value.');
  if (typeof body.value !== 'number' || !Number.isInteger(body.value) || body.value < 40 || body.value > 600) throw new HttpError(400, 'Value must be between 40 and 600 mg/dl.');
  if (!calendarDate.safeParse(body.date).success) throw new HttpError(400, 'Please enter a valid date.');
  if (body.date > today()) throw new HttpError(400, 'Date cannot be in the future.');
  if (typeof body.slot !== 'string' || !Object.hasOwn(slots, body.slot)) throw new HttpError(400, 'Please select a valid time slot.');
  return z.object({ value: z.number(), date: z.string(), slot: z.string(), notes: z.string().trim().max(500).default('') }).strict().parse(body);
}
const columns = 'id, value, to_char(reading_date,\'YYYY-MM-DD\') AS date, slot, notes, created_at AS "createdAt"';
const slotOrder = "CASE slot WHEN 'morning' THEN 1 WHEN 'after_breakfast' THEN 2 WHEN 'after_lunch' THEN 3 ELSE 4 END";
const filters = z.object({ from: calendarDate.optional(), to: calendarDate.optional() }).refine(v => !v.from || !v.to || v.from <= v.to, 'From must precede to');
app.get('/api/readings', patientOnly, async (req, res) => {
  const { from, to } = filters.parse(req.query);
  const limit = z.coerce.number().int().min(1).max(100).default(10).parse(req.query.limit);
  const page = z.coerce.number().int().min(1).max(100000).default(1).parse(req.query.page);
  const params = [req.user.id, from ?? null, to ?? null];
  const where = 'user_id=$1 AND ($2::date IS NULL OR reading_date >= $2::date) AND ($3::date IS NULL OR reading_date <= $3::date)';
  const { rows } = await pool.query(`SELECT ${columns} FROM readings WHERE ${where} ORDER BY reading_date DESC,${slotOrder},id LIMIT $4 OFFSET $5`, [...params, limit, (page - 1) * limit]);
  const { rows: [count] } = await pool.query(`SELECT count(*)::int AS total FROM readings WHERE ${where}`, params);
  res.json({ readings: rows, total: count.total, page, limit, pages: Math.ceil(count.total / limit) });
});
app.get('/api/readings/:id', patientOnly, async (req, res) => {
  const { rows: [reading] } = await pool.query(`SELECT ${columns} FROM readings WHERE id=$1 AND user_id=$2`, [uuid.parse(req.params.id), req.user.id]);
  if (!reading) return res.status(404).json({ error: 'Reading not found' }); res.json({ reading });
});
async function mutate(userId, operation) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT id FROM users WHERE id=$1 FOR UPDATE', [userId]);
    const result = await operation(client);
    await client.query('UPDATE users SET report_version=report_version+1 WHERE id=$1', [userId]);
    await client.query('COMMIT'); return result;
  } catch (error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); }
}
async function checkAvailability(client, userId, data, excludedId = null) {
  const { rows } = await client.query('SELECT slot FROM readings WHERE user_id=$1 AND reading_date=$2 AND ($3::uuid IS NULL OR id<>$3)', [userId, data.date, excludedId]);
  if (rows.length >= 4) throw new HttpError(409, 'You can add only 4 readings per day.');
  if (rows.some(row => row.slot === data.slot)) throw new HttpError(409, `You already have ${data.slot === 'morning' ? 'a' : 'an'} ${slots[data.slot]} reading for this date.`);
}
app.post('/api/readings', patientOnly, async (req, res) => {
  const data = validateReading(req.body);
  const result = await mutate(req.user.id, async client => {
    await checkAvailability(client, req.user.id, data);
    return client.query(`INSERT INTO readings(user_id,value,reading_date,slot,notes) VALUES($1,$2,$3,$4,$5) RETURNING ${columns}`, [req.user.id, data.value, data.date, data.slot, data.notes]);
  });
  res.status(201).json({ reading: result.rows[0] });
});
app.put('/api/readings/:id', patientOnly, async (req, res) => {
  const id = uuid.parse(req.params.id); const data = validateReading(req.body);
  const result = await mutate(req.user.id, async client => {
    if (!(await client.query('SELECT 1 FROM readings WHERE id=$1 AND user_id=$2', [id, req.user.id])).rowCount) throw new HttpError(404, 'Reading not found');
    await checkAvailability(client, req.user.id, data, id);
    return client.query(`UPDATE readings SET value=$1,reading_date=$2,slot=$3,notes=$4,updated_at=now() WHERE id=$5 AND user_id=$6 RETURNING ${columns}`, [data.value, data.date, data.slot, data.notes, id, req.user.id]);
  });
  res.json({ reading: result.rows[0] });
});
app.delete('/api/readings/:id', patientOnly, async (req, res) => {
  const id = uuid.parse(req.params.id);
  await mutate(req.user.id, async client => {
    const result = await client.query('DELETE FROM readings WHERE id=$1 AND user_id=$2', [id, req.user.id]);
    if (!result.rowCount) throw new HttpError(404, 'Reading not found'); return result;
  });
  res.status(204).end();
});
function reportBounds(type, selected) {
  const day = new Date(`${selected}T00:00:00Z`); const start = new Date(day); const end = new Date(day);
  if (type === 'daily') end.setUTCDate(end.getUTCDate() + 1);
  if (type === 'month-to-date') { start.setUTCDate(1); end.setUTCDate(end.getUTCDate() + 1); }
  if (type === 'monthly') { start.setUTCDate(1); start.setUTCMonth(start.getUTCMonth() - 1); end.setUTCDate(1); }
  if (start.getUTCFullYear() < 1 || end.getUTCFullYear() > 9999) throw new HttpError(400, 'Report date is outside the supported calendar.');
  return { start: start.toISOString().slice(0, 10), endExclusive: end.toISOString().slice(0, 10) };
}
app.get('/api/reports/:type', async (req, res) => {
  const type = z.enum(['daily', 'month-to-date', 'monthly']).parse(req.params.type);
  const selected = calendarDate.parse(req.query.date ?? today());
  let patientId = req.user.id;
  if (req.user.role === 'doctor') {
    patientId = uuid.parse(req.query.patientId);
    if (!(await pool.query('SELECT 1 FROM doctor_patients WHERE doctor_id=$1 AND patient_id=$2', [req.user.id, patientId])).rowCount) throw new HttpError(403, 'You can view reports only for your assigned patients.');
  } else if (req.query.patientId && req.query.patientId !== req.user.id) throw new HttpError(403, 'You can view only your own reports.');
  const { rows: [user] } = await pool.query('SELECT report_version FROM users WHERE id=$1', [patientId]);
  const { start, endExclusive } = reportBounds(type, selected);
  const result = await cached(`report:${patientId}:${user.report_version}:${type}:${selected}`, async () => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
      const params = [patientId, start, endExclusive];
      const where = 'user_id=$1 AND reading_date >= $2::date AND reading_date < $3::date';
      const { rows: [summary] } = await client.query(`SELECT count(*)::int AS count,round(avg(value),1)::float8 AS average,min(value) AS minimum,max(value) AS maximum FROM readings WHERE ${where}`, params);
      const { rows: series } = await client.query(`SELECT to_char(reading_date,'YYYY-MM-DD') AS date,count(*)::int AS count,round(avg(value),1)::float8 AS average FROM readings WHERE ${where} GROUP BY reading_date ORDER BY reading_date`, params);
      const { rows: readings } = await client.query(`SELECT ${columns} FROM readings WHERE ${where} ORDER BY reading_date,${slotOrder}`, params);
      await client.query('COMMIT'); return { type, selectedDate: selected, start, endExclusive, ...summary, series, readings };
    } catch (error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); }
  });
  res.json(result);
});
app.use((_req, res) => res.status(404).json({ error: 'Not found' }));
app.use((error, _req, res, _next) => {
  if (error instanceof HttpError) return res.status(error.status).json({ error: error.message });
  if (error instanceof z.ZodError) return res.status(400).json({ error: 'Validation failed', details: error.issues.map(i => ({ field: i.path.join('.'), message: i.message })) });
  if (error.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON' });
  if (error.type === 'entity.too.large') return res.status(413).json({ error: 'Request is too large' });
  if (error.code === '23505') return res.status(409).json({ error: 'A reading already exists for this time slot and date.' });
  if (error.constraint === 'reading_not_future') return res.status(400).json({ error: 'Date cannot be in the future.' });
  console.error(error); res.status(500).json({ error: 'Unexpected server error' });
});
