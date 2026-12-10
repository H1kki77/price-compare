// кошик, відстежувані товари та історія розрахунків (лише для авторизованих)
import { Router } from 'express';
import { pool, withTransaction } from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';
import { calculateBasket } from '../services/basket.js';

const router = Router();
router.use(['/cart', '/favorites', '/calculations'], requireAuth);

const MAX_QTY = 999;
const validQty = (q) => Number.isInteger(q) && q >= 1 && q <= MAX_QTY;
const QTY_ERROR = `Кількість має бути цілим числом від 1 до ${MAX_QTY}`;

async function loadCart(userId) {
  const result = await pool.query(
    `SELECT c.product_id, p.name, p.image_url, c.quantity,
            (SELECT MIN(price) FROM store_products sp WHERE sp.product_id = p.id AND sp.is_available) AS min_price
       FROM cart_items c JOIN products p ON p.id = c.product_id
      WHERE c.user_id = $1
      ORDER BY c.added_at`, [userId]);
  return result.rows;
}

router.get('/cart', async (req, res) => {
  res.json(await loadCart(req.user.id));
});

router.post('/cart', async (req, res) => {
  const productId = Number(req.body.productId);
  const quantity = req.body.quantity === undefined ? 1 : Number(req.body.quantity);
  if (!Number.isInteger(productId)) return res.status(400).json({ error: 'Некоректний товар' });
  if (!validQty(quantity)) return res.status(400).json({ error: QTY_ERROR });
  await pool.query(
    `INSERT INTO cart_items (user_id, product_id, quantity) VALUES ($1, $2, $3)
     ON CONFLICT (user_id, product_id) DO UPDATE SET quantity = LEAST(cart_items.quantity + EXCLUDED.quantity, ${MAX_QTY})`,
    [req.user.id, productId, quantity]);
  res.status(201).json(await loadCart(req.user.id));
});

router.put('/cart/:productId', async (req, res) => {
  const quantity = Number(req.body.quantity);
  if (!validQty(quantity)) return res.status(400).json({ error: QTY_ERROR });
  await pool.query('UPDATE cart_items SET quantity = $1 WHERE user_id = $2 AND product_id = $3',
    [quantity, req.user.id, Number(req.params.productId)]);
  res.json(await loadCart(req.user.id));
});

router.delete('/cart/:productId', async (req, res) => {
  await pool.query('DELETE FROM cart_items WHERE user_id = $1 AND product_id = $2', [req.user.id, Number(req.params.productId)]);
  res.json(await loadCart(req.user.id));
});

router.post('/cart/calculate', async (req, res) => {
  const cart = await loadCart(req.user.id);
  if (!cart.length) return res.status(400).json({ error: 'Кошик порожній' });

  const items = cart.map((c) => ({ productId: c.product_id, name: c.name, quantity: c.quantity }));
  const stores = (await pool.query('SELECT id, name FROM stores ORDER BY id')).rows;
  const prices = (await pool.query(
    `SELECT product_id AS "productId", store_id AS "storeId", price
       FROM store_products WHERE product_id = ANY($1) AND is_available`,
    [items.map((i) => i.productId)])).rows;

  const calc = calculateBasket(items, prices, stores);

  const calculationId = await withTransaction(async (db) => {
    const row = (await db.query(
      `INSERT INTO calculations (user_id, items_count, best_store_id, best_total, savings)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [req.user.id, items.length, calc.best?.storeId ?? null, calc.best?.total ?? null, calc.savings])).rows[0];
    for (const i of items) {
      await db.query('INSERT INTO calculation_items (calculation_id, product_id, name, quantity) VALUES ($1, $2, $3, $4)',
        [row.id, i.productId, i.name, i.quantity]);
    }
    for (const r of calc.results) {
      await db.query('INSERT INTO calculation_results (calculation_id, store_id, total, missing_count) VALUES ($1, $2, $3, $4)',
        [row.id, r.storeId, r.total, r.missingCount]);
    }
    return row.id;
  });

  res.json({ id: calculationId, items, ...calc });
});

router.get('/favorites', async (req, res) => {
  const result = await pool.query(
    `SELECT p.id, p.name, p.image_url,
            (SELECT MIN(price) FROM store_products sp WHERE sp.product_id = p.id AND sp.is_available) AS min_price
       FROM favorites f JOIN products p ON p.id = f.product_id
      WHERE f.user_id = $1 ORDER BY f.created_at DESC`, [req.user.id]);
  res.json(result.rows);
});

router.post('/favorites/:productId', async (req, res) => {
  await pool.query('INSERT INTO favorites (user_id, product_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
    [req.user.id, Number(req.params.productId)]);
  res.status(201).json({ ok: true });
});

router.delete('/favorites/:productId', async (req, res) => {
  await pool.query('DELETE FROM favorites WHERE user_id = $1 AND product_id = $2', [req.user.id, Number(req.params.productId)]);
  res.json({ ok: true });
});

router.get('/calculations', async (req, res) => {
  const result = await pool.query(
    `SELECT c.id, c.created_at, c.items_count, c.best_total, c.savings, s.name AS best_store
       FROM calculations c LEFT JOIN stores s ON s.id = c.best_store_id
      WHERE c.user_id = $1 ORDER BY c.created_at DESC`, [req.user.id]);
  res.json(result.rows);
});

router.get('/calculations/export.csv', async (req, res) => {
  const stores = (await pool.query('SELECT id, name FROM stores ORDER BY id')).rows;
  const calcs = (await pool.query(
    `SELECT c.id, c.created_at, c.items_count, s.name AS best_store, c.best_total, c.savings
       FROM calculations c LEFT JOIN stores s ON s.id = c.best_store_id
      WHERE c.user_id = $1 ORDER BY c.created_at DESC`, [req.user.id])).rows;
  const totals = (await pool.query(
    `SELECT r.calculation_id, r.store_id, r.total, r.missing_count FROM calculation_results r
       JOIN calculations c ON c.id = r.calculation_id WHERE c.user_id = $1`, [req.user.id])).rows;
  const items = (await pool.query(
    `SELECT i.calculation_id, i.name, i.quantity FROM calculation_items i
       JOIN calculations c ON c.id = i.calculation_id WHERE c.user_id = $1`, [req.user.id])).rows;

  // ' на початку, щоб Excel не сприйняв клітинку як формулу
  const cell = (v) => `"${String(v ?? '').replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
  const money = (v) => (v == null ? '' : Number(v).toFixed(2).replace('.', ','));
  const lines = [['Дата', 'Товари', 'Кількість позицій', ...stores.map((s) => s.name), 'Найвигідніше', 'Сума', 'Економія'].map(cell).join(';')];
  for (const c of calcs) {
    const goods = items.filter((i) => i.calculation_id === c.id).map((i) => `${i.name} × ${i.quantity}`).join(', ');
    const perStore = stores.map((s) => {
      const t = totals.find((r) => r.calculation_id === c.id && r.store_id === s.id);
      return t && t.missing_count < c.items_count ? money(t.total) : '';
    });
    lines.push([new Date(c.created_at).toLocaleString('uk-UA'), goods, c.items_count, ...perStore, c.best_store, money(c.best_total), money(c.savings)]
      .map(cell).join(';'));
  }
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="history.csv"');
  res.send('﻿' + lines.join('\r\n'));
});

router.get('/calculations/:id', async (req, res) => {
  const id = Number(req.params.id);
  const calc = (await pool.query('SELECT * FROM calculations WHERE id = $1 AND user_id = $2', [id, req.user.id])).rows[0];
  if (!calc) return res.status(404).json({ error: 'Розрахунок не знайдено' });
  const items = (await pool.query('SELECT product_id, name, quantity FROM calculation_items WHERE calculation_id = $1', [id])).rows;
  const results = (await pool.query(
    `SELECT s.name AS store, r.total, r.missing_count FROM calculation_results r JOIN stores s ON s.id = r.store_id
      WHERE r.calculation_id = $1 ORDER BY r.missing_count, r.total`, [id])).rows;
  res.json({ ...calc, items, results });
});

export default router;
