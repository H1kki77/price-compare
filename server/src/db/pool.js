// пул з'єднань з PostgreSQL і виконання запитів у транзакції
import pg from 'pg';
import 'dotenv/config';

pg.types.setTypeParser(1700, (v) => (v === null ? null : parseFloat(v)));

export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL || 'postgres://localhost:5432/price_compare',
  max: 10,
  // поріг для оператора %, стандартні 0.3 дають забагато зайвого
  options: '-c pg_trgm.similarity_threshold=0.45',
});

pool.on('error', (err) => console.error('PostgreSQL:', err.message));

export async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}
