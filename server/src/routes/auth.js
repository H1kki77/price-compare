// реєстрація, вхід, дані та зміна профілю користувача
import { Router } from 'express';
import bcrypt from 'bcrypt';
import { pool } from '../db/pool.js';
import { createToken, requireAuth } from '../middleware/auth.js';

const router = Router();
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD = 8;
const BCRYPT_ROUNDS = 10;

router.post('/register', async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const name = String(req.body.name || '').trim() || null;

  if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'Некоректна адреса електронної пошти' });
  if (password.length < MIN_PASSWORD) return res.status(400).json({ error: `Пароль має містити щонайменше ${MIN_PASSWORD} символів` });

  const hash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  try {
    const result = await pool.query(
      'INSERT INTO users (email, password_hash, name) VALUES ($1, $2, $3) RETURNING id, email, name',
      [email, hash, name],
    );
    const user = result.rows[0];
    res.status(201).json({ token: createToken(user), user });
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'Користувач з такою поштою вже існує' });
    throw err;
  }
});

// ліміт невдалих входів з однієї IP, зберігається в пам'яті
const MAX_FAILS = 10;
const BLOCK_MS = 15 * 60 * 1000;
const fails = new Map();
// щоб для неіснуючої пошти відповідь не приходила швидше
const DUMMY_HASH = bcrypt.hashSync('dummy-password', BCRYPT_ROUNDS);

router.post('/login', async (req, res) => {
  const f = fails.get(req.ip);
  if (f && Date.now() - f.since > BLOCK_MS) fails.delete(req.ip);
  if (fails.get(req.ip)?.count >= MAX_FAILS) {
    return res.status(429).json({ error: 'Забагато невдалих спроб входу, спробуйте через 15 хвилин' });
  }

  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const result = await pool.query('SELECT id, email, name, password_hash FROM users WHERE email = $1', [email]);
  const user = result.rows[0];
  const ok = await bcrypt.compare(password, user?.password_hash || DUMMY_HASH);
  if (!user || !ok) {
    const cur = fails.get(req.ip) || { count: 0, since: Date.now() };
    cur.count++;
    fails.set(req.ip, cur);
    return res.status(401).json({ error: 'Неправильна пошта або пароль' });
  }
  res.json({ token: createToken(user), user: { id: user.id, email: user.email, name: user.name } });
});

router.get('/me', requireAuth, async (req, res) => {
  const result = await pool.query('SELECT id, email, name, created_at FROM users WHERE id = $1', [req.user.id]);
  if (!result.rowCount) return res.status(404).json({ error: 'Користувача не знайдено' });
  res.json(result.rows[0]);
});

router.put('/profile', requireAuth, async (req, res) => {
  const { name, currentPassword, newPassword } = req.body;
  if (newPassword !== undefined && newPassword !== '') {
    if (String(newPassword).length < MIN_PASSWORD) {
      return res.status(400).json({ error: `Новий пароль має містити щонайменше ${MIN_PASSWORD} символів` });
    }
    const row = (await pool.query('SELECT password_hash FROM users WHERE id = $1', [req.user.id])).rows[0];
    if (!row || !(await bcrypt.compare(String(currentPassword || ''), row.password_hash))) {
      return res.status(400).json({ error: 'Чинний пароль введено неправильно' });
    }
    await pool.query('UPDATE users SET password_hash = $1 WHERE id = $2', [await bcrypt.hash(String(newPassword), BCRYPT_ROUNDS), req.user.id]);
  }
  if (name !== undefined) {
    await pool.query('UPDATE users SET name = $1 WHERE id = $2', [String(name).trim() || null, req.user.id]);
  }
  const result = await pool.query('SELECT id, email, name FROM users WHERE id = $1', [req.user.id]);
  res.json(result.rows[0]);
});

export default router;
