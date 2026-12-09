import bcrypt from 'bcrypt';
import { pool } from './db.js';
import { migrate } from './migrate.js';
try {
  if (!process.env.DEMO_PASSWORD || process.env.DEMO_PASSWORD.length < 10 || Buffer.byteLength(process.env.DEMO_PASSWORD) > 72) throw new Error('Set DEMO_PASSWORD to 10–72 bytes before seeding');
  await migrate();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(71848202)');
    const { rows: [calendar] } = await client.query("SELECT to_char(now() AT TIME ZONE 'Asia/Kolkata','YYYY-MM-DD') AS today");
    const email = (process.env.DEMO_EMAIL ?? 'demo@sweety.example').toLowerCase();
    const hash = await bcrypt.hash(process.env.DEMO_PASSWORD, 12);
    const { rows: [user] } = await client.query('INSERT INTO users(name,email,password_hash) VALUES($1,$2,$3) ON CONFLICT(email) DO UPDATE SET email=excluded.email RETURNING id,role', ['Demo User', email, hash]);
    if (user.role !== 'patient') throw new Error('DEMO_EMAIL belongs to a doctor; choose a patient demo email.');
    for (let day = 0; day < 45; day++) {
      for (let index = 0; index < 4; index++) {
        const measured = new Date(`${calendar.today}T00:00:00Z`); measured.setUTCDate(measured.getUTCDate() - day);
        const date = measured.toISOString().slice(0,10);
        await client.query('INSERT INTO readings(user_id,value,reading_date,slot,notes,demo_key) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING', [user.id, 86 + ((day * 13 + index * 17) % 73), date, ['morning','after_breakfast','after_lunch','after_dinner'][index], 'Synthetic demo reading', `${user.id}:${date}:${index}`]);
      }
    }
    await client.query('UPDATE users SET report_version=report_version+1 WHERE id=$1', [user.id]);
    if (process.env.DEMO_DOCTOR_EMAIL && process.env.DEMO_DOCTOR_PASSWORD) {
      if (process.env.DEMO_DOCTOR_PASSWORD.length < 10 || Buffer.byteLength(process.env.DEMO_DOCTOR_PASSWORD) > 72) throw new Error('DEMO_DOCTOR_PASSWORD must be 10–72 bytes.');
      const doctorHash = await bcrypt.hash(process.env.DEMO_DOCTOR_PASSWORD,12);
      const { rows: [doctor] } = await client.query('INSERT INTO users(name,email,password_hash,role) VALUES($1,$2,$3,\'doctor\') ON CONFLICT(email) DO UPDATE SET email=excluded.email RETURNING id,role', ['Dr. Taylor (Demo)',process.env.DEMO_DOCTOR_EMAIL.toLowerCase(),doctorHash]);
      if (doctor.role !== 'doctor') throw new Error('DEMO_DOCTOR_EMAIL belongs to a patient; choose a different email.');
      await client.query('INSERT INTO doctor_patients(doctor_id,patient_id) VALUES($1,$2) ON CONFLICT DO NOTHING',[doctor.id,user.id]);
    }
    await client.query('COMMIT'); console.log(`Demo patient ${email} and sample readings are ready. Existing passwords are preserved.`);
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
} catch (error) { console.error(error.message); process.exitCode = 1; }
finally { await pool.end(); }
