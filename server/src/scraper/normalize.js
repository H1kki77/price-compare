// нормалізація назв, розбір фасування і ціна за одиницю
const UNIT_MAP = {
  'кг': ['kg', 1], 'г': ['kg', 0.001], 'гр': ['kg', 0.001],
  'л': ['l', 1], 'мл': ['l', 0.001],
  'шт': ['pcs', 1],
};

// фасування: «900 г», «10 шт», «4 x 100 г», «1 л x 6»
const PACK_RE = /(?:(\d+)\s*(?:ф\/п\s*)?[xх×*]\s*)?(\d+(?:[.,]\d+)?)\s*(кг|гр|г|мл|л|шт)(?![а-яіїєґa-z])(?:\s*[xх×*]\s*(\d+)(?:\s*шт)?)?/i;

export function parsePack(text) {
  if (!text) return null;
  const m = String(text).toLowerCase().replace(/мінімальне замовлення\s*\d+\s*шт/g, '').match(PACK_RE);
  if (!m) return null;
  const count = parseInt(m[1] || m[4] || '1', 10);
  const value = parseFloat(m[2].replace(',', '.'));
  const [unit, factor] = UNIT_MAP[m[3]];
  const qty = +(count * value * factor).toFixed(3);
  return qty > 0 ? { qty, unit } : null;
}

export function unitPrice(price, packQty) {
  if (!packQty || packQty <= 0) return null;
  return +(price / packQty).toFixed(2);
}

// магазини іноді пишуть латинські літери замість кириличних («Мaсло»)
const LATIN_TO_CYRILLIC = { a: 'а', c: 'с', e: 'е', i: 'і', o: 'о', p: 'р', x: 'х', y: 'у' };

export function normalizeName(title) {
  return String(title)
    .toLowerCase()
    .replace(/[aceiopxy](?=[а-яіїєґ])|(?<=[а-яіїєґ])[aceiopxy]/g, (ch) => LATIN_TO_CYRILLIC[ch])
    .replace(/[’'`ʼ]/g, '')
    .replace(new RegExp(PACK_RE.source, 'gi'), ' ')
    .replace(/(\d),(\d)/g, '$1.$2')
    .replace(/[«»"„“”()[\],;:!?/\\|+–—-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// чи товар справді той, що шукали, а не «без цукру» чи «зі смаком сметани»
export function matchesQuery(title, query) {
  const word = String(query).toLowerCase().split(/\s+/)[0];
  const stem = word.slice(0, Math.max(3, word.length - 2));
  const words = normalizeName(title).split(' ');
  return words.some((w, i) => w.startsWith(stem) && w.length <= word.length + 1 && !['без', 'смаком'].includes(words[i - 1]));
}

export function parsePrice(text) {
  if (text === null || text === undefined) return null;
  const n = parseFloat(String(text).replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(n) ? +n.toFixed(2) : null;
}
