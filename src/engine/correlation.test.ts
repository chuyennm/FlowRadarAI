import { test } from 'node:test';
import assert from 'node:assert/strict';
import { corrMatrix, pearson, returns, type Pt } from './correlation.ts';

test('pearson basics', () => {
  const a = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  assert.ok(Math.abs(pearson(a, a.map((x) => x * 3 + 1))! - 1) < 1e-12);
  assert.ok(Math.abs(pearson(a, a.map((x) => -x))! + 1) < 1e-12);
  assert.equal(pearson([1, 2], [2, 1]), null); // too few points
});

test('returns: yields in bp, prices in %', () => {
  assert.equal(returns('US10Y', [['d1', 4.0], ['d2', 4.1]]).get('d2')!.toFixed(6), '10.000000');
  assert.equal(returns('XAU', [['d1', 100], ['d2', 102]]).get('d2')!.toFixed(6), '2.000000');
});

test('matrix aligns on common dates (weekend crypto points ignored for stocks)', () => {
  const days = Array.from({ length: 40 }, (_, i) => `2026-01-${String(i + 1).padStart(2, '0')}`);
  let p = 100;
  const spx: Pt[] = days.map((d, i) => [d, (p *= 1 + Math.sin(i) / 100)]);
  const btc: Pt[] = [...spx.map(([d, v]) => [d, v * 2] as Pt), ['2026-02-15', 999]];
  const m = corrMatrix({ SPX: spx, BTC: btc }, ['SPX', 'BTC'], 20, 35);
  assert.ok(m[0][1].short! > 0.99);
  assert.equal(m[0][1].broke, false);
});
