// Novus і Ашан: API платформи zakaz.ua
import { get } from '../http.js';
import { parsePack } from '../normalize.js';

export async function search(query, cfg, limit) {
  const url = `${cfg.apiUrl}/stores/${cfg.storeId}/products/search/?q=${encodeURIComponent(query)}&per_page=${limit}`;
  const data = await get(url);
  return (data.results || []).map((it) => {
    const price = it.price / 100;
    const old = it.discount?.status ? it.discount.old_price / 100 : null;
    let pack = null;
    if (it.unit === 'kg') pack = { qty: 1, unit: 'kg' };
    else pack = parsePack(it.title) || (it.weight ? { qty: +(it.weight / 1000).toFixed(3), unit: 'kg' } : null);
    return {
      externalId: it.ean || it.sku,
      title: it.title,
      brand: it.producer?.trademark || null,
      price: +price.toFixed(2),
      oldPrice: old && old > price ? +old.toFixed(2) : null,
      pack,
      // в API трапляються не лише цифрові штрихкоди
      ean: /^\d{8,14}$/.test(it.ean) ? it.ean : null,
      imageUrl: it.img?.s350x350 || null,
      url: it.web_url || null,
      available: Boolean(it.in_stock),
    };
  }).filter((o) => o.title && Number.isFinite(o.price));
}
