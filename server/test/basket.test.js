import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculateBasket } from '../src/services/basket.js';

const stores = [{ id: 1, name: 'АТБ' }, { id: 2, name: 'Сільпо' }, { id: 3, name: 'Novus' }];
const items = [
  { productId: 10, name: 'Молоко', quantity: 2 },
  { productId: 20, name: 'Хліб', quantity: 1 },
];

test('сума по мережах, ранжування і економія', () => {
  const prices = [
    { productId: 10, storeId: 1, price: 40 }, { productId: 20, storeId: 1, price: 25 },
    { productId: 10, storeId: 2, price: 45 }, { productId: 20, storeId: 2, price: 30 },
    { productId: 10, storeId: 3, price: 38 },
  ];
  const r = calculateBasket(items, prices, stores);
  assert.equal(r.best.store, 'АТБ');
  assert.equal(r.best.total, 105);
  assert.equal(r.results[1].total, 120);
  assert.equal(r.results[2].store, 'Novus');
  assert.equal(r.results[2].missingCount, 1);
  assert.equal(r.savings, 15);
});

test('кілька пропозицій одного товару в мережі – береться найдешевша', () => {
  const prices = [{ productId: 10, storeId: 1, price: 40 }, { productId: 10, storeId: 1, price: 35 }];
  const r = calculateBasket([items[0]], prices, [stores[0]]);
  assert.equal(r.best.total, 70);
});

test('жодного товару ніде немає', () => {
  const r = calculateBasket(items, [], stores);
  assert.equal(r.best, null);
  assert.equal(r.savings, 0);
});

test('жодна мережа не має всіх товарів – найкращої ціни немає', () => {
  const prices = [{ productId: 10, storeId: 1, price: 40 }, { productId: 20, storeId: 2, price: 30 }];
  const r = calculateBasket(items, prices, stores);
  assert.equal(r.best, null);
  assert.equal(r.savings, 0);
  assert.equal(r.results[0].missingCount, 1);
});
