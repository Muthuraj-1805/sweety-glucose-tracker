import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import bcrypt from 'bcrypt';
import { Queue, QueueEvents } from 'bullmq';
import { pool } from '../src/db.js';
const connection={host:'redis',port:6379};
const queue=new Queue('daily-reminders',{connection});
const events=new QueueEvents('daily-reminders',{connection});
let userId;
try{
  const hash=await bcrypt.hash(randomUUID(),12);
  const {rows:[user]}=await pool.query('INSERT INTO users(name,email,password_hash) VALUES($1,$2,$3) RETURNING id',['Synthetic Reminder Check',`reminder-${randomUUID()}@sweety.example`,hash]);
  userId=user.id;
  await events.waitUntilReady();
  const job=await queue.add('check-readings',{}, {removeOnComplete:50,removeOnFail:50});
  const result=await job.waitUntilFinished(events,30000);
  assert.ok(result.reminders>=1);
  console.log(JSON.stringify({result:'passed',jobId:job.id,syntheticPatientId:userId,reminders:result.reminders}));
}finally{
  if(userId)await pool.query('DELETE FROM users WHERE id=$1',[userId]);
  await events.close();await queue.close();await pool.end();
}
