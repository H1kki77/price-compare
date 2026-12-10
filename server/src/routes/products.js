// мережі, категорії, підказки, пошук з фільтрами, картка товару та історія цін
import { Router } from 'express';
import { pool } from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';
import { normalizeName, unitPrice } from '../scraper/normalize.js';

const router = Router();
const PAGE_SIZE = 12;
const MAX_PAGE = 1000;
const SORTS = {
  price: 'min_price ASC',
  name: 'p.name COLLATE "uk-UA-x-icu" ASC',
  discount: 'max_discount DESC NULLS LAST',
};

router.get('/stores', async (_req, res) => {
  res.json((await pool.query('SELECT id, code, name, website FROM stores ORDER BY id')).rows);
});
router.get('/categories', async (_req, res) => {
  res.json((await pool.query('SELECT id, name FROM categories ORDER BY id')).rows);
});

router.get('/products/suggest', async (req, res) => {
  const q = normalizeName(req.query.q || '');
  if (q.length < 2) return res.json([]);
  const result = await pool.query(
    `SELECT id, name FROM products
      WHERE normalized_name ILIKE '%' || $1 || '%' OR normalized_name % $1
      ORDER BY similarity(normalized_name, $1) DESC
      LIMIT 8`,
    [q],
  );
  res.json(result.rows);
});

router.get('/products', async (req, res) => {
  const where = ['sp.is_available'];
  const params = [];
  const add = (value) => { params.push(value); return `$${params.length}`; };

  const q = normalizeName(req.query.q || '');
  if (q) {
    const words = q.split(' ').filter(Boolean);
    const allWords = words.map((w) => `p.normalized_name ILIKE '%' || ${add(w)} || '%'`).join(' AND ');
    // усі слова запиту, або схожа назва (якщо є описка)
    where.push(`((${allWords}) OR p.normalized_name % ${add(q)})`);
  }
  if (req.query.category) where.push(`p.category_id = ${add(Number(req.query.category))}`);
  const storeIds = String(req.query.stores || '').split(',').map(Number).filter(Boolean);
  if (storeIds.length) where.push(`sp.store_id = ANY(${add(storeIds)})`);
  if (req.query.promo === '1') where.push('sp.old_price IS NOT NULL');
  const having = [];
  if (req.query.minPrice) having.push(`MIN(sp.price) >= ${add(Number(req.query.minPrice))}`);
  if (req.query.maxPrice) having.push(`MIN(sp.price) <= ${add(Number(req.query.maxPrice))}`);

  const sort = Object.hasOwn(SORTS, req.query.sort) ? SORTS[req.query.sort]
    : (q ? `similarity(p.normalized_name, ${add(q)}) DESC` : SORTS.name);
  // p.id – щоб при однакових значеннях сторінки не перемішувались
  const orderBy = `${sort}, p.id`;

  const page = Math.min(MAX_PAGE, Math.max(1, parseInt(req.query.page, 10) || 1));
  const sql = `
    SELECT p.id, p.name, p.image_url, p.pack_qty, p.pack_unit,
           MIN(sp.price) AS min_price,
           MAX(CASE WHEN sp.old_price IS NOT NULL THEN round((1 - sp.price / sp.old_price) * 100) END) AS max_discount,
           COUNT(*) OVER () AS total
      FROM products p
      JOIN store_products sp ON sp.product_id = p.id
     WHERE ${where.join(' AND ')}
     GROUP BY p.id
     ${having.length ? `HAVING ${having.join(' AND ')}` : ''}
     ORDER BY ${orderBy}
     LIMIT ${PAGE_SIZE} OFFSET ${(page - 1) * PAGE_SIZE}`;
  const rows = (await pool.query(sql, params)).rows;
  const total = rows.length ? Number(rows[0].total) : 0;

  // ціни мереж для карток поточної сторінки
  const ids = rows.map((r) => r.id);
  const offers = ids.length ? (await pool.query(
    `SELECT sp.product_id, s.id AS store_id, s.name AS store, sp.price, sp.old_price
       FROM store_products sp JOIN stores s ON s.id = sp.store_id
      WHERE sp.product_id = ANY($1) AND sp.is_available
        AND (cardinality($2::int[]) = 0 OR sp.store_id = ANY($2))
      ORDER BY sp.price`, [ids, storeIds])).rows : [];

  res.json({
    page,
    pages: Math.ceil(total / PAGE_SIZE),
    total,
    items: rows.map((r) => {
      const own = offers.filter((o) => o.product_id === r.id);
      return {
        id: r.id,
        name: r.name,
        image: r.image_url,
        pack: r.pack_qty ? { qty: r.pack_qty, unit: r.pack_unit } : null,
        minPrice: r.min_price,
        maxDiscount: r.max_discount,
        bestStore: own[0]?.store ?? null,
        offers: own.map(({ product_id, ...o }) => o),
      };
    }),
  });
});

router.get('/products/:id', async (req, res) => {
  const id = Number(req.params.id);
  const product = (await pool.query(
    `SELECT p.id, p.name, p.brand, p.image_url, p.pack_qty, p.pack_unit, c.name AS category
       FROM products p LEFT JOIN categories c ON c.id = p.category_id WHERE p.id = $1`, [id])).rows[0];
  if (!product) return res.status(404).json({ error: 'Товар не знайдено' });

  const offers = (await pool.query(
    `SELECT sp.id, s.id AS store_id, s.name AS store, sp.title, sp.url, sp.price, sp.old_price,
            sp.is_available, sp.updated_at
       FROM stores s
       LEFT JOIN store_products sp ON sp.store_id = s.id AND sp.product_id = $1
      ORDER BY s.id`, [id])).rows;

  res.json({
    ...product,
    offers: offers.map((o) => ({
      ...o,
      is_available: Boolean(o.id) && o.is_available,
      unit_price: o.price != null ? unitPrice(o.price, product.pack_qty) : null,
    })),
  });
});

router.get('/products/:id/history', requireAuth, async (req, res) => {
  const days = Math.min(365, Math.max(1, parseInt(req.query.days, 10) || 30));
  const result = await pool.query(
    `SELECT s.name AS store, ph.price, ph.recorded_at
       FROM price_history ph
       JOIN store_products sp ON sp.id = ph.store_product_id
       JOIN stores s ON s.id = sp.store_id
      WHERE sp.product_id = $1 AND ph.recorded_at >= now() - make_interval(days => $2)
      ORDER BY ph.recorded_at`,
    [Number(req.params.id), days],
  );
  res.json(result.rows);
});

export default router;
