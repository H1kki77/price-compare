// зіставлення пропозицій мереж з картками товарів
import { normalizeName } from './normalize.js';

export const SIMILARITY_THRESHOLD = 0.5;
export const OTHER_EAN_THRESHOLD = 0.7;

export function percentTokens(name) {
  return [...name.matchAll(/(\d+(?:\.\d+)?)\s*%/g)].map((m) => `${parseFloat(m[1])}%`).sort().join('|');
}

export async function findOrCreateProduct(db, storeId, offer, categoryId) {
  // пропозиція вже прив'язана до картки
  const known = await db.query(
    'SELECT product_id FROM store_products WHERE store_id = $1 AND external_id = $2',
    [storeId, offer.externalId],
  );
  if (known.rowCount) return { productId: known.rows[0].product_id, created: false };

  // той самий штрихкод
  if (offer.ean) {
    const byEan = await db.query('SELECT id FROM products WHERE ean = $1 LIMIT 1', [offer.ean]);
    if (byEan.rowCount) return { productId: byEan.rows[0].id, created: false };
  }

  const name = normalizeName(offer.title);
  const brand = offer.brand ? normalizeName(offer.brand) : null;
  const qty = offer.pack?.qty ?? null;
  const unit = offer.pack?.unit ?? null;
  // схожа назва, те саме фасування і бренд, і в цій мережі такої картки ще немає
  const similar = await db.query(
    `SELECT p.id, p.normalized_name, similarity(p.normalized_name, $1) AS sim
       FROM products p
      WHERE p.normalized_name % $1
        AND similarity(p.normalized_name, $1) >= $2
        AND ((p.pack_unit IS NULL AND $3::text IS NULL)
             OR (p.pack_unit = $3 AND abs(p.pack_qty - $4) <= 0.02 * $4))
        AND CASE
              WHEN p.brand_norm IS NOT NULL AND $5::text IS NOT NULL THEN p.brand_norm = $5
              WHEN $5::text IS NOT NULL THEN ' ' || p.normalized_name LIKE '% ' || left($5, 5) || '%'
              WHEN p.brand_norm IS NOT NULL THEN ' ' || $1 LIKE '% ' || left(p.brand_norm, 5) || '%'
              ELSE TRUE
            END
        AND (p.ean IS NULL OR $7::text IS NULL OR similarity(p.normalized_name, $1) >= $8)
        AND NOT EXISTS (SELECT 1 FROM store_products sp WHERE sp.product_id = p.id AND sp.store_id = $6)
      ORDER BY sim DESC
      LIMIT 5`,
    [name, SIMILARITY_THRESHOLD, unit, qty, brand, storeId, offer.ean, OTHER_EAN_THRESHOLD],
  );
  // жирність має збігатися: 2,5% і 3,2% – різні товари
  const pct = percentTokens(name);
  const match = similar.rows.find((r) => percentTokens(r.normalized_name) === pct);
  if (match) {
    const id = match.id;
    await db.query(
      `UPDATE products SET brand = COALESCE(brand, $2), brand_norm = COALESCE(brand_norm, $5),
              ean = COALESCE(ean, $3), image_url = COALESCE(image_url, $4)
        WHERE id = $1`,
      [id, offer.brand, offer.ean, offer.imageUrl, brand],
    );
    return { productId: id, created: false };
  }

  const ins = await db.query(
    `INSERT INTO products (name, normalized_name, brand, brand_norm, category_id, pack_qty, pack_unit, ean, image_url)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
    [offer.title, name, offer.brand, brand, categoryId, qty, unit, offer.ean, offer.imageUrl],
  );
  return { productId: ins.rows[0].id, created: true };
}

export async function saveOffer(db, storeId, productId, offer) {
  const prev = await db.query(
    'SELECT id, price, old_price FROM store_products WHERE store_id = $1 AND external_id = $2',
    [storeId, offer.externalId],
  );
  if (!prev.rowCount) {
    const ins = await db.query(
      `INSERT INTO store_products (store_id, product_id, external_id, title, url, price, old_price, is_available)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
      [storeId, productId, offer.externalId, offer.title, offer.url, offer.price, offer.oldPrice, offer.available],
    );
    await db.query('INSERT INTO price_history (store_product_id, price, old_price) VALUES ($1, $2, $3)',
      [ins.rows[0].id, offer.price, offer.oldPrice]);
    return 'new';
  }
  const row = prev.rows[0];
  const changed = row.price !== offer.price || (row.old_price ?? null) !== (offer.oldPrice ?? null);
  await db.query(
    `UPDATE store_products SET title = $2, url = $3, price = $4, old_price = $5, is_available = $6, updated_at = now()
      WHERE id = $1`,
    [row.id, offer.title, offer.url, offer.price, offer.oldPrice, offer.available],
  );
  // в історію пишемо лише зміну ціни
  if (changed) {
    await db.query('INSERT INTO price_history (store_product_id, price, old_price) VALUES ($1, $2, $3)',
      [row.id, offer.price, offer.oldPrice]);
    return 'changed';
  }
  return 'same';
}
