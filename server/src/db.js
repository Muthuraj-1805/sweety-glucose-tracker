import pg from 'pg';
export const pool = new pg.Pool({ max: 10, connectionTimeoutMillis: 3000, idleTimeoutMillis: 10000 });
pool.on('error', (error) => console.error('Database connection error:', error.message));
