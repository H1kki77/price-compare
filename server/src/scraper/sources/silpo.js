// Сільпо: JSON API сайту мережі
import { get } from '../http.js';
import { parsePack } from '../normalize.js';

export async function search(query, cfg, limit) {
  const url = `${cfg.apiUrl}?limit=${limit}&offset=0&search=${encodeURIComponent(query)}`;
  const data = await get(url);
  return (data.items || []).map((it) => {
    const weighted = Boolean(it.weighted) || it.ratio === 'кг';
    const price = weighted ? it.price : (it.displayPrice ?? it.price);
    const oldPrice = weighted ? it.oldPrice : (it.displayOldPrice ?? it.oldPrice);
    return {
      externalId: String(it.externalProductId ?? it.id),
      title: it.title,
      brand: it.brandTitle || null,
      price,
      oldPrice: oldPrice && oldPrice > price ? oldPrice : null,
      pack: weighted ? { qty: 1, unit: 'kg' } : (parsePack(it.displayRatio) || parsePack(it.title)),
      ean: null,
      imageUrl: it.icon ? `https://images.silpo.ua/products/300x300/${it.icon}` : null,
      url: it.slug ? `${cfg.siteUrl}/product/${it.slug}` : null,
      available: (it.stock ?? 1) > 0,
    };
  }).filter((o) => o.title && typeof o.price === 'number');
}
