import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyzeGold, rsi, type Bar, type GoldData } from './goldAnalysis.ts';

const series = (fn: (i: number) => number, n = 200, wick = 5): Bar[] =>
  Array.from({ length: n }, (_, i) => {
    const c = fn(i), o = fn(i - 1);
    return [`d${String(i).padStart(4, '0')}`, o, Math.max(o, c) + wick, Math.min(o, c) - wick, c];
  });
const data = (b: Bar[]): GoldData => ({ v: 1, updatedAt: 0, d: b, w: b, m: b });

test('steady rise → uptrend, only a BUY scenario below price with stop under the zone', () => {
  const b = series((i) => 2000 + i * 5 + Math.sin(i / 3) * 12);
  const price = b.at(-1)![4];
  const r = analyzeGold(data(b), price);
  assert.equal(r.d.trend, 'UP');
  assert.equal(r.scenarios.length, 1);
  const s = r.scenarios[0];
  assert.equal(s.side, 'BUY');
  assert.ok(s.zone[0] < price && s.stop < s.zone[0] && s.target > s.zone[1]);
});

test('steady fall → downtrend, SELL scenario with stop above the zone', () => {
  const b = series((i) => 4000 - i * 5 + Math.sin(i / 3) * 12);
  const r = analyzeGold(data(b), b.at(-1)![4]);
  assert.equal(r.d.trend, 'DOWN');
  assert.equal(r.scenarios[0].side, 'SELL');
  assert.ok(r.scenarios[0].stop > r.scenarios[0].zone[1]);
});

test('sideways mid-range → both edges offered and stance is stand aside', () => {
  const b = series((i) => 3000 + Math.sin(i / 2) * 40);
  const r = analyzeGold(data(b), 3000);
  assert.equal(r.d.trend, 'RANGE');
  assert.equal(r.scenarios.length, 2);
  assert.equal(r.stance, 'STAND_ASIDE');
});

test('breakout and news are flagged as anomalies; basis shifts the levels', () => {
  const b = series((i) => 3000 + Math.sin(i / 2) * 40);
  const r = analyzeGold(data(b), 3150, 1, { newsInHours: 3, newsName: 'CPI' });
  assert.ok(r.anomalies.some((a) => a.text.includes('vượt đỉnh 20 ngày')));
  assert.ok(r.anomalies.some((a) => a.text.includes('CPI')));
  assert.ok(analyzeGold(data(b), 3000, 1.01).d.hi20 > analyzeGold(data(b), 3000).d.hi20);
  assert.equal(rsi([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]), 100);
});
