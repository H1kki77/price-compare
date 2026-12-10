import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsePack, normalizeName, unitPrice, parsePrice, matchesQuery } from '../src/scraper/normalize.js';

test('фасування: грами, мілілітри, кілограми, літри, штуки', () => {
  assert.deepEqual(parsePack('Молоко Галичина 2,5% 950г'), { qty: 0.95, unit: 'kg' });
  assert.deepEqual(parsePack('Сік 0,95 л'), { qty: 0.95, unit: 'l' });
  assert.deepEqual(parsePack('Вода 1500 мл'), { qty: 1.5, unit: 'l' });
  assert.deepEqual(parsePack('Цукор 1кг'), { qty: 1, unit: 'kg' });
  assert.deepEqual(parsePack('Яйця курячі С1 10шт'), { qty: 10, unit: 'pcs' });
  assert.deepEqual(parsePack('Йогурт 4x115г'), { qty: 0.46, unit: 'kg' });
  assert.deepEqual(parsePack('Чай чорний 2г*100шт'), { qty: 0.2, unit: 'kg' });
  assert.deepEqual(parsePack('Чай (25 ф/п х 2г) Lovare'), { qty: 0.05, unit: 'kg' });
  assert.deepEqual(parsePack('Тунець 80г х 3шт'), { qty: 0.24, unit: 'kg' });
  assert.equal(parsePack('Хліб житній'), null);
  assert.equal(parsePack('Яйце куряче СВ мінімальне замовлення 20шт'), null);
});

test('фасування не плутає одиницю з початком слова', () => {
  assert.equal(parsePack('Молоко 2,5% гірське'), null);
});

test('нормалізація назви прибирає фасування, лапки і регістр', () => {
  assert.equal(normalizeName('Молоко «Галичина» ультрапастеризоване 2,5% 950г'),
    'молоко галичина ультрапастеризоване 2.5%');
  assert.equal(normalizeName('МОЛОКО Галичина ультрапастеризоване 2,5%, 0,95 кг'),
    'молоко галичина ультрапастеризоване 2.5%');
  assert.equal(matchesQuery('Яйце куряче С1', 'яйця курячі'), true);
  assert.equal(matchesQuery('Паста томатна Чумак', 'зубна паста'), false);
  assert.equal(matchesQuery('Батончик Snickers', 'батон'), false);
  assert.equal(matchesQuery('Йогурт без цукру', 'цукор'), false);
  assert.equal(matchesQuery('Чипси зі смаком сметани', 'сметана'), false);
  assert.equal(matchesQuery('Шоколад молочний Milka', 'молоко 2,5%'), false);
  assert.equal(matchesQuery('Крупа гречана', 'гречка'), true);
  assert.equal(normalizeName('Мaслo Своя лiнiя'), 'масло своя лінія');
  assert.equal(normalizeName('Milka Oreo'), 'milka oreo');
});

test('ціна за одиницю', () => {
  assert.equal(unitPrice(74.99, 0.95), 78.94);
  assert.equal(unitPrice(10, null), null);
});

test('розбір ціни', () => {
  assert.equal(parsePrice('71.90'), 71.9);
  assert.equal(parsePrice('1 071,90'), 1071.9);
  assert.equal(parsePrice('abc'), null);
});

import { percentTokens } from '../src/scraper/matcher.js';
test('відсотки в назві для зіставлення', () => {
  assert.equal(percentTokens('сметана молокія 15%'), '15%');
  assert.equal(percentTokens('молоко 2.5% ультрапастеризоване'), '2.5%');
  assert.notEqual(percentTokens('сметана 15%'), percentTokens('сметана 20%'));
  assert.equal(percentTokens('хліб житній'), '');
});
