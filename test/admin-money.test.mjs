import test from 'node:test';
import assert from 'node:assert/strict';
import { formatPrice, parsePrice } from '../public/admin/money.js';

test('prices typed the Brazilian way', () => {
  for (const [text, cents] of [
    ['189,90', 18990],
    ['189.90', 18990],
    ['1.234,56', 123456],
    ['1.234', 123400],
    ['12', 1200],
    ['12,5', 1250],
    ['R$ 49,00', 4900],
    ['R$ 49', 4900],
    ['0', 0],
    ['0,00', 0],
    ['0,05', 5],
    ['1.234.567,89', 123456789],
    ['12.5', 1250],
    ['', null],
    ['  ', null],
  ]) {
    assert.equal(parsePrice(text), cents, text);
  }

  for (const text of ['12,345', 'abc', '-5', '1,2,3', '1.234.56', '12,', ',50', 'R$', '12..34', '1.23.45']) {
    assert.throws(() => parsePrice(text), RangeError, text);
  }

  assert.equal(formatPrice(123456), '1.234,56');
  assert.equal(formatPrice(18990), '189,90');
  assert.equal(formatPrice(0), '0,00');
  assert.equal(formatPrice(5), '0,05');
  assert.equal(formatPrice(null), '');
});
