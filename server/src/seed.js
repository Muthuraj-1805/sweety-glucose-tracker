import bcrypt from 'bcryptjs';
import { pool } from './db.js';
import { migrate } from './migrate.js';
try {
  if (!process.env.DEMO_PASSWORD || process.env.DEMO_PASSWORD.length < 10 || Buffer.byteLength(process.env.DEMO_PASSWORD) > 72) throw new Error('Set DEMO_PASSWORD to 10–72 bytes before seeding');
  await migrate();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(71848202)');
    const email = (process.env.DEMO_EMAIL ?? 'demo@sweety.example').toLowerCase();
    const hash = await bcrypt.hash(process.env.DEMO_PASSWORD, 12);
    const { rows: [user] } = await client.query('INSERT INTO users(name,email,password_hash) VALUES($1,$2,$3) ON CONFLICT(email) DO UPDATE SET email=excluded.email RETURNING id', ['Demo User', email, hash]);
    for (let day = 0; day < 14; day++) {
      for (let index = 0; index < 4; index++) {
        const measured = new Date(); measured.setUTCDate(measured.getUTCDate() - day - 1); measured.setUTCHours(7 + index * 4, 0, 0, 0);
        await client.query('INSERT INTO readings(user_id,value,measured_at,context,notes,demo_key) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(demo_key) DO NOTHING', [user.id, 86 + ((day * 13 + index * 17) % 73), measured, ['fasting','before_meal','after_meal','bedtime'][index], 'Synthetic demo reading', `${user.id}:sample:${day}:${index}`]);
      }
    }
    await client.query('UPDATE users SET report_version=report_version+1 WHERE id=$1', [user.id]);
    await client.query('COMMIT'); console.log(`Demo user ${email} and sample readings are ready. Existing passwords are preserved.`);
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
} catch (error) { console.error(error.message); process.exitCode = 1; }
finally { await pool.end(); }
