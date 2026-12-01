import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeRecognizedItems } from '../worker/src/recognition.ts';

const normalize = (items) => normalizeRecognizedItems(items, new Map());

test('corrects known category confusions from the supplied screenshots', () => {
  const result = normalize([
    { name: 'Бытовые услуги', category: 'Автоуслуги', percentage: 15 },
    { name: 'Питомцы', category: 'Детские товары', percentage: 7 },
    { name: 'Вет клиники и зоомагазины', category: 'Медицина', percentage: 5 },
    { name: 'Железнодорожные билеты', category: 'Транспорт', percentage: 3 },
    { name: 'Перекресток Доставка', category: 'Продукты', percentage: 10 },
  ]);
  assert.deepEqual(result.map(x => x.category), ['Бытовые услуги', 'Питомцы', 'Питомцы', 'Железнодорожные билеты', 'Перекрёсток Доставка']);
});

test('keeps taxi and carsharing scopes exact', () => {
  const result = normalize([
    { name: 'Каршеринг', category: 'Такси', percentage: 5 },
    { name: 'Такси', category: 'Каршеринг', percentage: 3 },
    { name: 'Каршеринг и такси', category: 'Транспорт', percentage: 7 },
  ]);
  assert.deepEqual(result.map(x => x.category), ['Каршеринг', 'Такси', 'Каршеринг и такси']);
});

test('keeps fuel scopes distinct and rejects negative discounts', () => {
  const result = normalize([
    { name: 'Yandex Fuel', category: 'АЗС', percentage: 3 },
    { name: 'Топливо в Городе', category: 'АЗС', percentage: 4 },
    { name: 'Заправки', category: 'Топливо', percentage: 3 },
    { name: 'Eats and Delivery', category: 'Доставка', percentage: -50 },
  ]);
  assert.deepEqual(result.map(x => x.category), ['Яндекс Заправки', 'Топливо в городе', 'АЗС']);
});

test('preserves OTP-specific categories instead of broad model guesses', () => {
  const result = normalize([
    { name: 'Duty Free', category: 'Шоппинг в городе', percentage: 5 },
    { name: 'Сувениры', category: 'Шоппинг в городе', percentage: 5 },
    { name: 'ЖКХ', category: 'Другое', percentage: 3 },
    { name: 'Отдых и путешествия', category: 'Отели', percentage: 5 },
  ]);
  assert.deepEqual(result.map(x => x.category), ['Duty Free', 'Сувениры', 'ЖКХ', 'Отдых и путешествия']);
});
