import test from 'node:test';
import assert from 'node:assert/strict';
import { assessCot, assessFunds, fundDays, isExpiry, type FundsData } from './goldFunds.ts';

const base = (gld: [string, number][], gldm: [string, number][]): FundsData => ({ v: 1, updatedAt: 0, p90: 5, cot: [], etf: { GLD: gld, GLDM: gldm } });

test('changes use each fund\'s own sessions; a missing session is null, not a flow', () => {
  const d = fundDays(base(
    [['2026-12-14', 100], ['2026-12-15', 103], ['2026-12-17', 90]],
    [['2026-12-14', 20], ['2026-12-15', 21], ['2026-12-16', 22]],
  ).etf);
  assert.deepEqual(d.map((x) => [x.d, x.by.GLD, x.by.GLDM, x.net]), [['2026-12-17', -13, null, -13], ['2026-12-16', null, 1, 1], ['2026-12-15', 3, 1, 4]]);
});

const rise = (from: string, vals: number[]): [string, number][] => vals.map((v, i) => [`2026-12-${String(+from + i).padStart(2, '0')}`, v]);

test('consensus needs two funds on the same side for two sessions', () => {
  const two = assessFunds(base(rise('14', [100, 101, 102]), rise('14', [20, 21, 22])))!;
  assert.deepEqual(two.consensus, { side: 'BUY', funds: ['GLD', 'GLDM'], sessions: 2, strong: false });
  assert.equal(assessFunds(base(rise('14', [100, 101, 102, 103]), rise('14', [20, 21, 22, 23])))!.consensus!.strong, true);
  // a flat day (under 0.05%) breaks the run; opposite sides never agree
  assert.equal(assessFunds(base(rise('14', [100, 101, 102, 102.01]), rise('14', [20, 21, 22, 23])))!.consensus, null);
  assert.equal(assessFunds(base(rise('14', [100, 99, 98]), rise('14', [20, 21, 22])))!.consensus, null);
});

test('a fund that stopped updating does not vote', () => {
  assert.equal(assessFunds(base(rise('14', [100, 101, 102]), rise('01', [20, 21, 22])))!.consensus, null);
});

test('option expiry is the third Friday', () => {
  assert.deepEqual(['2026-12-18', '2026-12-11', '2026-12-17', '2026-05-15', '2026-08-21'].map(isExpiry), [true, false, false, true, true]);
});

test('COT compares with a report at least 5 days older', () => {
  const c = assessCot([['2026-12-01', 100, 50], ['2026-12-08', 120, 40], ['2026-12-14', 200, 10], ['2026-12-16', 130, 30]])!;
  assert.equal(c.net, 100);
  assert.equal(c.prevD, '2026-12-08');
  assert.equal(c.chg, 20);
  assert.equal(assessCot([]), null);
});
