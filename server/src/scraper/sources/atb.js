// АТБ: розбір HTML-сторінки пошуку
import * as cheerio from 'cheerio';
import { get } from '../http.js';
import { parsePrice, parsePack } from '../normalize.js';

export async function search(query, cfg, limit) {
  const url = `${cfg.baseUrl}/sch?query=${encodeURIComponent(query)}`;
  const html = await get(url, { responseType: 'text' });
  const $ = cheerio.load(html);
  const offers = [];
  $('article.catalog-item').each((_, el) => {
    if (offers.length >= limit) return false;
    const card = $(el);
    const link = card.find('.catalog-item__title a');
    const title = link.text().trim();
    const href = link.attr('href');
    const price = parsePrice(card.find('data.product-price__top').attr('value'));
    if (!title || !href || price === null) return undefined;
    const oldPrice = parsePrice(card.find('data.product-price__bottom').attr('value'));
    const wish = card.find('a[href*="wishlist?id="]').attr('href') || '';
    const externalId = (wish.match(/id=(\d+)/) || [])[1] || href.split('/').pop();
    const unitLabel = card.find('.product-price__unit').first().text().trim();
    const weighted = unitLabel.includes('кг');
    offers.push({
      externalId,
      title,
      brand: null,
      price,
      oldPrice: oldPrice && oldPrice > price ? oldPrice : null,
      pack: weighted ? { qty: 1, unit: 'kg' } : parsePack(title),
      ean: null,
      imageUrl: card.find('img.catalog-item__img').attr('src') || null,
      url: cfg.baseUrl + href,
      available: true,
    });
    return undefined;
  });
  return offers;
}
