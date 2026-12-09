import assert from 'node:assert/strict';
import { pool } from '../src/db.js';
import Redis from 'ioredis';
// Deliberate, reversible smoke check using an existing synthetic demo account.
const base = process.env.VERIFY_BASE_URL ?? 'http://127.0.0.1:5000/api';
let cookie, createdId, cache;
async function call(path, method = 'GET', body) {
  const response = await fetch(base + path, { method, headers: { 'Content-Type':'application/json', ...(cookie ? { Cookie:cookie } : {}) }, ...(body ? { body:JSON.stringify(body) } : {}) });
  const data = response.status === 204 ? null : await response.json();
  return { response, data };
}
try {
  const health = await call('/health'); assert.equal(health.response.status,200);
  if(health.data.cache==='connected')cache=new Redis(process.env.REDIS_URL,{maxRetriesPerRequest:0,connectTimeout:1000});
  const login = await call('/auth/login','POST',{ email:process.env.DEMO_EMAIL,password:process.env.DEMO_PASSWORD });
  assert.equal(login.response.status,200);cookie=login.response.headers.get('set-cookie').split(';')[0];
  const userId=login.data.user.id;
  let date;
  // Find an unoccupied historical date without overwriting seeded or user-entered data.
  for(let day=60;day<400;day++) {
    const candidate=new Date();candidate.setUTCDate(candidate.getUTCDate()-day);
    const iso=candidate.toISOString().slice(0,10);
    if(!(await pool.query('SELECT 1 FROM readings WHERE user_id=$1 AND reading_date=$2 LIMIT 1',[userId,iso])).rowCount){date=iso;break;}
  }
  assert.ok(date,'Need an unoccupied historical smoke-test date');
  const path=`/reports/daily?date=${date}`;
  async function checkCached(expected){
    if(!cache)return;
    const {rows:[user]}=await pool.query('SELECT report_version FROM users WHERE id=$1',[userId]);
    const stored=await cache.get(`report:${userId}:${user.report_version}:daily:${date}`);
    assert.ok(stored,'Expected a real Redis cache entry');
    assert.equal(JSON.parse(stored).average,expected);
  }
  assert.equal((await call(path)).data.count,0);
  const created=await call('/readings','POST',{ date,slot:'morning',value:123,notes:'Temporary runtime verification' });
  assert.equal(created.response.status,201);createdId=created.data.reading.id;
  assert.equal((await call(path)).data.average,123);
  await checkCached(123);
  assert.equal((await call(path)).data.average,123);
  assert.equal((await call(`/readings/${createdId}`,'PUT',{date,slot:'morning',value:145})).response.status,200);
  assert.equal((await call(path)).data.average,145);
  await checkCached(145);
  for(const type of ['daily','month-to-date','monthly'])assert.equal((await call(`/reports/${type}?date=${date}`)).response.status,200);
  assert.equal((await call(`/readings/${createdId}`,'DELETE')).response.status,204);createdId=null;
  assert.equal((await call(path)).data.count,0);
  await checkCached(null);
  console.log(JSON.stringify({ result:'passed',base,database:'connected',authentication:'passed',crud:'passed',reports:'3 passed',cache:health.data.cache,cleanup:'passed' }));
} finally {
  if(createdId&&cookie)await call(`/readings/${createdId}`,'DELETE');
  cache?.disconnect();
  await pool.end();
}
