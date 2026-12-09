import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { rateLimit } from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { pool } from './db.js';
import { cached, redis } from './cache.js';

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) throw new Error('JWT_SECRET must contain at least 32 characters');
export const app = express();
app.disable('x-powered-by');
app.use(helmet(), express.json({ limit: '16kb' }), cookieParser());
app.use((req, res, next) => {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && req.headers.origin && req.headers.origin !== process.env.APP_ORIGIN) {
    return res.status(403).json({ error: 'Origin not allowed' });
  }
  next();
});
app.get('/api/health', async (_req, res) => {
  try { await pool.query('SELECT 1'); res.json({ status: 'ok', database: 'connected', cache: redis?.status === 'ready' ? 'connected' : 'disabled-or-unavailable' }); }
  catch { res.status(503).json({ status: 'unhealthy', database: 'unavailable' }); }
});
const cookieOptions = { httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production', path: '/api', maxAge: 86400000 };
const credentials = z.object({ email: z.email().max(254).transform(v => v.toLowerCase().trim()), password: z.string().min(10).max(72).refine(v => Buffer.byteLength(v, 'utf8') <= 72, 'Password must be at most 72 bytes') });
const registration = credentials.extend({ name: z.string().trim().min(1).max(100) });
const publicUser = user => ({ id: user.id, name: user.name, email: user.email });
const loginLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: process.env.NODE_ENV === 'test' ? 500 : 50, standardHeaders: 'draft-8', legacyHeaders: false, message: { error: 'Too many authentication attempts. Try again later.' } });
function issueSession(res, user) {
  res.cookie('session', jwt.sign({ sub: user.id }, process.env.JWT_SECRET, { expiresIn: '1d', issuer: 'sweety', audience: 'sweety-web' }), cookieOptions);
}
app.post('/api/auth/register', loginLimit, async (req, res) => {
  const data = registration.parse(req.body);
  const hash = await bcrypt.hash(data.password, 12);
  try {
    const { rows: [user] } = await pool.query('INSERT INTO users(name,email,password_hash) VALUES($1,$2,$3) RETURNING id,name,email', [data.name, data.email, hash]);
    issueSession(res, user); res.status(201).json({ user });
  } catch (error) { if (error.code === '23505') return res.status(409).json({ error: 'Email is already registered' }); throw error; }
});
// Precomputed dummy hash keeps unknown-email and incorrect-password paths comparable.
const dummyHash = await bcrypt.hash('synthetic-dummy-password', 12);
app.post('/api/auth/login', loginLimit, async (req, res) => {
  const data = credentials.parse(req.body);
  const { rows: [user] } = await pool.query('SELECT * FROM users WHERE email=$1', [data.email]);
  const valid = await bcrypt.compare(data.password, user?.password_hash ?? dummyHash);
  if (!user || !valid) return res.status(401).json({ error: 'Invalid email or password' });
  issueSession(res, user); res.json({ user: publicUser(user) });
});
app.post('/api/auth/logout', (_req, res) => { res.clearCookie('session', { ...cookieOptions, maxAge: undefined }); res.status(204).end(); });
app.use('/api', async (req, res, next) => {
  let claims;
  try { claims = jwt.verify(req.cookies.session, process.env.JWT_SECRET, { issuer: 'sweety', audience: 'sweety-web', algorithms: ['HS256'] }); }
  catch { return res.status(401).json({ error: 'Please sign in' }); }
  const { rows: [user] } = await pool.query('SELECT id,name,email FROM users WHERE id=$1', [claims.sub]);
  if (!user) return res.status(401).json({ error: 'Please sign in' });
  req.user = user; next();
});
app.get('/api/auth/me', (req, res) => res.json({ user: req.user }));
const context = z.enum(['fasting', 'before_meal', 'after_meal', 'bedtime', 'other']);
const readingSchema = z.object({
  value: z.number().min(20).max(600).refine(v => Math.abs(v * 100 - Math.round(v * 100)) < 0.000001, 'Use at most two decimal places'),
  measuredAt: z.iso.datetime({ offset: true }).refine(v => new Date(v).getTime() <= Date.now() + 60000, 'Reading cannot be in the future'),
  context,
  notes: z.string().trim().max(500).default(''),
}).strict();
const uuid = z.uuid();
const date = z.iso.date().refine(v => new Date(v).toISOString().slice(0, 10) === v, 'Invalid calendar date');
const filters = z.object({ from: date.optional(), to: date.optional() }).refine(v => !v.from || !v.to || v.from <= v.to, 'From must precede to');
const columns = 'id, value::float8 AS value, measured_at AS "measuredAt", context, notes, created_at AS "createdAt"';
app.get('/api/readings', async (req, res) => {
  const { from, to } = filters.parse(req.query);
  const limit = z.coerce.number().int().min(1).max(100).default(50).parse(req.query.limit);
  const offset = z.coerce.number().int().min(0).max(1000000).default(0).parse(req.query.offset);
  const params = [req.user.id, from ?? null, to ?? null];
  const where = 'user_id=$1 AND ($2::date IS NULL OR measured_at >= $2::date::timestamp AT TIME ZONE \'UTC\') AND ($3::date IS NULL OR measured_at < ($3::date + 1)::timestamp AT TIME ZONE \'UTC\')';
  const { rows } = await pool.query(`SELECT ${columns} FROM readings WHERE ${where} ORDER BY measured_at DESC,id LIMIT $4 OFFSET $5`, [...params, limit, offset]);
  const { rows: [count] } = await pool.query(`SELECT count(*)::int AS total FROM readings WHERE ${where}`, params);
  res.json({ readings: rows, total: count.total, limit, offset });
});
app.get('/api/readings/:id', async (req, res) => {
  const { rows: [reading] } = await pool.query(`SELECT ${columns} FROM readings WHERE id=$1 AND user_id=$2`, [uuid.parse(req.params.id), req.user.id]);
  if (!reading) return res.status(404).json({ error: 'Reading not found' });
  res.json({ reading });
});
async function mutate(userId, operation) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await operation(client);
    await client.query('UPDATE users SET report_version=report_version+1 WHERE id=$1', [userId]);
    await client.query('COMMIT'); return result;
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
}
app.post('/api/readings', async (req, res) => {
  const data = readingSchema.parse(req.body);
  const result = await mutate(req.user.id, client => client.query(`INSERT INTO readings(user_id,value,measured_at,context,notes) VALUES($1,$2,$3,$4,$5) RETURNING ${columns}`, [req.user.id, data.value, data.measuredAt, data.context, data.notes]));
  res.status(201).json({ reading: result.rows[0] });
});
app.put('/api/readings/:id', async (req, res) => {
  const id = uuid.parse(req.params.id); const data = readingSchema.parse(req.body);
  const result = await mutate(req.user.id, client => client.query(`UPDATE readings SET value=$1,measured_at=$2,context=$3,notes=$4,updated_at=now() WHERE id=$5 AND user_id=$6 RETURNING ${columns}`, [data.value, data.measuredAt, data.context, data.notes, id, req.user.id]));
  if (!result.rowCount) return res.status(404).json({ error: 'Reading not found' });
  res.json({ reading: result.rows[0] });
});
app.delete('/api/readings/:id', async (req, res) => {
  const id = uuid.parse(req.params.id);
  const result = await mutate(req.user.id, client => client.query('DELETE FROM readings WHERE id=$1 AND user_id=$2', [id, req.user.id]));
  if (!result.rowCount) return res.status(404).json({ error: 'Reading not found' });
  res.status(204).end();
});
app.get('/api/reports/:type', async (req, res) => {
  const type = z.enum(['daily', 'weekly', 'monthly']).parse(req.params.type);
  const selected = date.parse(req.query.date ?? new Date().toISOString().slice(0, 10));
  const { rows: [user] } = await pool.query('SELECT report_version FROM users WHERE id=$1', [req.user.id]);
  const result = await cached(`report:${req.user.id}:${user.report_version}:${type}:${selected}`, async () => {
    const unit = { daily: 'day', weekly: 'week', monthly: 'month' }[type];
    const { rows: [bounds] } = await pool.query(`SELECT date_trunc($1,$2::date::timestamp) AT TIME ZONE 'UTC' AS start, (date_trunc($1,$2::date::timestamp) + ('1 ' || $1)::interval) AT TIME ZONE 'UTC' AS finish`, [unit, selected]);
    const params = [req.user.id, bounds.start, bounds.finish];
    const { rows: [summary] } = await pool.query('SELECT count(*)::int AS count, round(avg(value),2)::float8 AS average, min(value)::float8 AS minimum, max(value)::float8 AS maximum FROM readings WHERE user_id=$1 AND measured_at >= $2 AND measured_at < $3', params);
    const { rows: series } = await pool.query(`SELECT to_char(measured_at AT TIME ZONE 'UTC','YYYY-MM-DD') AS date,count(*)::int AS count,round(avg(value),2)::float8 AS average FROM readings WHERE user_id=$1 AND measured_at >= $2 AND measured_at < $3 GROUP BY 1 ORDER BY 1`, params);
    return { type, timezone: 'UTC', start: bounds.start, endExclusive: bounds.finish, ...summary, series };
  });
  res.json(result);
});
app.use((_req, res) => res.status(404).json({ error: 'Not found' }));
app.use((error, _req, res, _next) => {
  if (error instanceof z.ZodError) return res.status(400).json({ error: 'Validation failed', details: error.issues.map(i => ({ field: i.path.join('.'), message: i.message })) });
  if (error.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON' });
  if (error.type === 'entity.too.large') return res.status(413).json({ error: 'Request is too large' });
  console.error(error); res.status(500).json({ error: 'Unexpected server error' });
});
