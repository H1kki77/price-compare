// збір цін з усіх мереж: запуск вручну або за розкладом
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool, withTransaction } from '../db/pool.js';
import { setDelay } from './http.js';
import { findOrCreateProduct, saveOffer } from './matcher.js';
import { matchesQuery } from './normalize.js';
import * as atb from './sources/atb.js';
import * as silpo from './sources/silpo.js';
import * as zakaz from './sources/zakaz.js';

const ADAPTERS = { atb, silpo, zakaz };
const STALE_DAYS = 3;

const configPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../config/sources.json');

export async function loadConfig() {
  return JSON.parse(await fs.readFile(configPath, 'utf8'));
}

async function scrapeStore(source, cfg, categories) {
  const store = (await pool.query('SELECT id, name FROM stores WHERE code = $1', [source.store])).rows[0];
  if (!store) throw new Error(`мережу ${source.store} не знайдено в таблиці stores`);
  const run = (await pool.query('INSERT INTO scrape_runs (store_id) VALUES ($1) RETURNING id', [store.id])).rows[0];
  const adapter = ADAPTERS[source.type];
  const stats = { seen: 0, created: 0, changed: 0, errors: 0 };

  for (const { q, category } of cfg.queries) {
    try {
      const offers = await adapter.search(q, source, cfg.itemsPerQuery);
      await withTransaction(async (db) => {
        for (const offer of offers) {
          // категорію ставимо, лише якщо товар відповідає запиту
          const categoryId = matchesQuery(offer.title, q) ? categories.get(category) ?? null : null;
          const { productId, created } = await findOrCreateProduct(db, store.id, offer, categoryId);
          const result = await saveOffer(db, store.id, productId, offer);
          stats.seen++;
          if (created) stats.created++;
          if (result === 'changed') stats.changed++;
        }
      });
    } catch (err) {
      stats.errors++;
      await pool.query('INSERT INTO scrape_errors (run_id, url, message) VALUES ($1, $2, $3)',
        [run.id, `${source.store}: ${q}`, err.message]);
    }
  }

  // не оновлювалось 3 дні – вважаємо, що товару немає
  await pool.query(
    `UPDATE store_products SET is_available = FALSE
      WHERE store_id = $1 AND updated_at < now() - make_interval(days => $2)`,
    [store.id, STALE_DAYS],
  );
  const status = stats.errors === 0 ? 'ok' : (stats.errors === cfg.queries.length ? 'failed' : 'partial');
  await pool.query(
    `UPDATE scrape_runs SET finished_at = now(), status = $2, items_seen = $3, items_new = $4, prices_changed = $5
      WHERE id = $1`,
    [run.id, status, stats.seen, stats.created, stats.changed],
  );
  console.log(`${store.name}: ${status}, пропозицій ${stats.seen}, нових карток ${stats.created}, змін цін ${stats.changed}, помилок ${stats.errors}`);
  return stats;
}

export async function runScrape(onlyStores = []) {
  const cfg = await loadConfig();
  setDelay(cfg.requestDelayMs);
  const categories = new Map((await pool.query('SELECT id, name FROM categories')).rows.map((r) => [r.name, r.id]));
  const sources = cfg.sources.filter((s) => !onlyStores.length || onlyStores.includes(s.store));
  for (const source of sources) {
    try {
      setDelay(source.delayMs ?? cfg.requestDelayMs);
      await scrapeStore(source, cfg, categories);
    } catch (err) {
      console.error(`${source.store}: ${err.message}`);
    }
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  runScrape(process.argv.slice(2))
    .catch((err) => { console.error(err); process.exitCode = 1; })
    .finally(() => pool.end());
}
