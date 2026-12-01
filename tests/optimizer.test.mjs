import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appendUniqueOffers, optimize } from '../src/lib/optimizer.ts';
const offer = (id, bankId, category, percentage) => ({ id, bankId, category, percentage, notes:'', name:'', selected:true });
test('reassigns a flexible bank to cover more categories', () => {
  const rows = [offer('a',1,'food',10),offer('b',2,'food',9),offer('c',1,'taxi',8)];
  assert.deepEqual(optimize(rows,{1:1,2:1}),new Set(['b','c']));
});
test('maximizes percentage among equally complete allocations without duplicate coverage', () => {
  const rows = [offer('a',1,'food',10),offer('b',2,'food',9),offer('c',1,'taxi',8),offer('d',2,'taxi',3)];
  assert.deepEqual(optimize(rows,{1:1,2:1}),new Set(['b','c']));
  assert.deepEqual(optimize(rows,{1:2,2:2}),new Set(['a','c']));
});
test('honors a zero bank limit', () => {
  assert.deepEqual(optimize([offer('a',1,'food',10)],{1:0}),new Set());
});

test('always selects T-Bank 1% base cashback', () => {
  const rows = [offer('base', 1, 'Все покупки', 1), offer('shopping', 1, 'Шопинг в городе', 25), offer('service', 1, 'Автосервисы', 20)];
  assert.deepEqual(optimize(rows, { 1: 1 }, { 1: 'Tbank' }), new Set(['base']));
});

test('allows another bank base cashback above 1% in addition to T-Bank base', () => {
  const rows = [offer('tbase', 1, 'Все покупки', 1), offer('obase', 2, 'На всё', 1.5)];
  assert.deepEqual(optimize(rows, { 1: 1, 2: 1 }, { 1: 'Т-Банк', 2: 'ОТП Банк' }), new Set(['tbase', 'obase']));
});

test('prioritizes trains over high-percent art for a constrained bank', () => {
  const rows = [
    offer('train', 6, 'Железнодорожные билеты', 3),
    offer('art', 6, 'Искусство', 25),
    offer('dixy', 6, 'Дикси Доставка', 18),
    offer('crossroads', 6, 'Перекрёсток Доставка', 10),
    offer('carshare', 6, 'Каршеринг', 5),
  ];
  const picked = optimize(rows, { 6: 4 }, { 6: 'Ozon' });
  assert.equal(picked.has('train'), true);
  assert.equal(picked.has('art'), false);
});

test('treats fuel variants as alternatives and chooses rate before generic scope', () => {
  const rows = [offer('generic', 14, 'АЗС', 3), offer('city', 1, 'Топливо в городе', 4), offer('yandex', 2, 'Яндекс Заправки', 3)];
  assert.deepEqual(optimize(rows, { 14: 1, 1: 1, 2: 1 }, { 1: 'Tbank', 2: 'Яндекс', 14: 'WB Банк' }), new Set(['city']));
  assert.deepEqual(optimize(rows, { 14: 1, 1: 0, 2: 0 }, { 1: 'Tbank', 2: 'Яндекс', 14: 'WB Банк' }), new Set(['generic']));
});

test('reserves the highest fuel offer before filling the bank with larger unrelated rates', () => {
  const rows = [offer('base', 1, 'Все покупки', 1), offer('city', 1, 'Топливо в городе', 4), offer('shopping', 1, 'Шопинг в городе', 25), offer('service', 1, 'Автосервисы', 20), offer('yandex', 2, 'Яндекс Заправки', 3)];
  const picked = optimize(rows, { 1: 3, 2: 1 }, { 1: 'Tbank', 2: 'Яндекс' });
  assert.deepEqual(picked, new Set(['base', 'city', 'shopping']));
});

test('keeps taxi, carsharing, and their combined offer separate', () => {
  const rows = [offer('taxi', 1, 'Такси', 3), offer('car', 2, 'Каршеринг', 5), offer('both', 3, 'Каршеринг и такси', 7)];
  assert.deepEqual(optimize(rows, { 1: 1, 2: 1, 3: 1 }), new Set(['taxi', 'car', 'both']));
});

test('deduplicates overlapping screenshots by bank, category, and rate', () => {
  const existing = [offer('home-1', 13, 'Дом и ремонт', 5), offer('flowers-1', 13, 'Цветы', 10)];
  const incoming = [offer('home-2', 13, 'Дом и ремонт', 5), offer('flowers-2', 13, 'Цветы', 10), offer('beauty', 13, 'Красота', 5)];
  assert.deepEqual(appendUniqueOffers(existing, incoming).map(x => x.id), ['home-1', 'flowers-1', 'beauty']);
});
