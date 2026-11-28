import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classifyCycle, marketView, sahm } from './fedCycle.ts';
import { computeTrackRecord, type History } from './trackRecord.ts';

// 2022–2026 path of the upper bound (abridged)
const P = [
  { d: '2019-10-31', rate: 1.75 }, { d: '2020-03-16', rate: 0.25 }, { d: '2022-03-17', rate: 0.5 }, { d: '2022-05-05', rate: 1.0 },
  { d: '2022-06-16', rate: 1.75 }, { d: '2022-07-28', rate: 2.5 }, { d: '2022-09-22', rate: 3.25 },
  { d: '2022-11-03', rate: 4.0 }, { d: '2022-12-15', rate: 4.5 }, { d: '2023-02-02', rate: 4.75 },
  { d: '2023-03-23', rate: 5.0 }, { d: '2023-05-04', rate: 5.25 }, { d: '2023-07-27', rate: 5.5 }, { d: '2024-09-19', rate: 5.0 }, { d: '2024-12-19', rate: 4.5 },
  { d: '2025-12-11', rate: 3.75 }, { d: '2026-09-17', rate: 4.0 },
];

test('fed cycle phases follow the real 2021–2026 path', () => {
  assert.equal(classifyCycle(P, '2021-06-30')!.phase, 'TROUGH'); // zero rates after the 2020 cuts
  assert.equal(classifyCycle(P, '2022-06-30')!.phase, 'HIKE_EARLY');
  assert.equal(classifyCycle(P, '2023-05-01')!.phase, 'HIKE_LATE'); // > 9 months into hikes
  assert.equal(classifyCycle(P, '2024-03-01')!.phase, 'PEAK'); // on hold since Jul 2023
  assert.equal(classifyCycle(P, '2024-11-01')!.phase, 'CUT_EARLY');
  assert.equal(classifyCycle(P, '2025-12-30')!.phase, 'CUT_LATE');
  const now = classifyCycle(P, '2026-11-28')!;
  assert.equal(now.phase, 'HIKE_EARLY'); // first hike after the cuts
  assert.equal(now.moves, 1);
  assert.equal(now.cycleBp, 25);
});

test('market view & Sahm rule', () => {
  assert.equal(marketView(0.74).id, 'HIKES');
  assert.equal(marketView(-0.6).id, 'CUTS');
  assert.equal(marketView(0.1).id, 'HOLD');
  const calm = Array(15).fill(4.0);
  assert.equal(sahm(calm), 0);
  assert.ok(sahm([...Array(12).fill(3.5), 4.0, 4.2, 4.4])! >= 0.5);
});

test('track record forward returns use only later rows', () => {
  const h: History = {
    v: 1, updatedAt: 0, backfilledAt: 0, assets: ['SPX'], changes: [],
    rows: [
      ['2026-01-01', 'RISK_ON', 60, [100], 'b'],
      ['2026-01-02', 'RISK_OFF', 60, [110], 'b'],
      ['2026-01-05', 'RISK_ON', 60, [99], 'b'],
    ],
  };
  const t = computeTrackRecord(h, 1);
  const on = t.stats.find((s) => s.id === 'RISK_ON')!;
  assert.equal(on.assets.SPX.n, 1); // last row has no future
  assert.ok(Math.abs(on.assets.SPX.avg - 10) < 1e-9);
  assert.equal(on.hit, 1);
  const off = t.stats.find((s) => s.id === 'RISK_OFF')!;
  assert.equal(off.hit, 1); // SPX fell after RISK_OFF
});
