import { randomBytes } from 'node:crypto';
console.log([
  'POSTGRES_DB=sweety',
  'POSTGRES_USER=sweety',
  `POSTGRES_PASSWORD=${randomBytes(24).toString('hex')}`,
  `JWT_SECRET=${randomBytes(48).toString('hex')}`,
  'REDIS_ENABLED=false',
  'DEMO_EMAIL=demo@sweety.example',
  `DEMO_PASSWORD=${randomBytes(24).toString('hex')}`,
  'DEMO_DOCTOR_EMAIL=doctor@sweety.example',
  `DEMO_DOCTOR_PASSWORD=${randomBytes(24).toString('hex')}`,
].join('\n'));
