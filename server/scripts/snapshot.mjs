import { pool } from '../src/db.js';
try {
  const { rows:[snapshot] }=await pool.query("SELECT count(*)::int AS readings, md5(coalesce(string_agg(id::text || ':' || user_id::text || ':' || reading_date::text || ':' || slot || ':' || value::text || ':' || notes, '|' ORDER BY id),'')) AS fingerprint FROM readings");
  const { rows:[users] }=await pool.query('SELECT count(*)::int AS users FROM users');
  console.log(JSON.stringify({...snapshot,...users}));
} finally { await pool.end(); }
