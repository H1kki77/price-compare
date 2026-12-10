// сервер API: маршрути, обробка помилок і щоденний збір цін за розкладом
import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import cron from 'node-cron';
import { pool } from './db/pool.js';
import { runScrape } from './scraper/run.js';
import authRoutes from './routes/auth.js';
import productRoutes from './routes/products.js';
import userRoutes from './routes/user.js';

const app = express();
app.disable('x-powered-by');
app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173' }));
app.use(express.json({ limit: '100kb' }));
// express 5 не створює req.body, якщо запит без JSON
app.use((req, _res, next) => { req.body ??= {}; next(); });

app.get('/api/health', async (_req, res) => {
  const db = await pool.query('SELECT 1 AS ok').then(() => 'ok').catch(() => 'error');
  res.json({ status: 'ok', db });
});

app.use('/api/auth', authRoutes);
app.use('/api', productRoutes);
app.use('/api', userRoutes);
app.use('/api', (_req, res) => res.status(404).json({ error: 'Маршрут не знайдено' }));

// коди PostgreSQL, коли клієнт передав некоректні дані
const BAD_INPUT = ['22P02', '22003', '22001', '23503', '23514'];
app.use((err, _req, res, _next) => {
  if (err.type === 'entity.parse.failed' || BAD_INPUT.includes(err.code)) {
    return res.status(400).json({ error: 'Некоректні дані запиту' });
  }
  console.error(err);
  res.status(err.status || 500).json({ error: err.expose ? err.message : 'Внутрішня помилка сервера' });
});

const schedule = process.env.SCRAPE_CRON || '0 3 * * *';
let scraping = false;
cron.schedule(schedule, async () => {
  if (scraping) return;
  scraping = true;
  try { await runScrape(); } catch (err) { console.error('збір цін:', err.message); } finally { scraping = false; }
}, { timezone: 'Europe/Kyiv' });

const port = Number(process.env.PORT) || 4000;
app.listen(port, () => console.log(`API: http://localhost:${port} (збір цін за розкладом «${schedule}»)`));

export default app;
