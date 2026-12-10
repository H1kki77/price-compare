// форматування цін, фасування і дат
export function formatPrice(value) {
  if (value === null || value === undefined) return '–';
  return `${Number(value).toFixed(2).replace('.', ',')} ₴`;
}

const UNIT_NAMES = { kg: 'кг', l: 'л', pcs: 'шт' };

export function formatPack(pack) {
  if (!pack || !pack.qty) return '';
  const qty = Number(pack.qty);
  if (qty < 1 && pack.unit === 'kg') return `${Math.round(qty * 1000)} г`;
  if (qty < 1 && pack.unit === 'l') return `${Math.round(qty * 1000)} мл`;
  return `${String(qty).replace('.', ',')} ${UNIT_NAMES[pack.unit] || ''}`;
}

export function unitBase(qty, unit) {
  if (unit === 'kg') return { label: '100 г', factor: 0.1 };
  if (unit === 'l') return { label: '100 мл', factor: 0.1 };
  if (unit === 'pcs' && Number(qty) === 1) return null;
  return { label: UNIT_NAMES[unit] || 'од', factor: 1 };
}

export function formatDate(value) {
  return new Date(value).toLocaleDateString('uk-UA');
}

export function initials(nameOrEmail) {
  const parts = String(nameOrEmail || '?').split(/[\s@]+/).filter(Boolean);
  return parts.slice(0, 2).map((p) => p[0].toUpperCase()).join('');
}
