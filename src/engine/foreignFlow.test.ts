import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assessForeign, finalRows, type FlowRow } from './foreignFlow.ts';

const ty = 1e9;
const mk = (v: number[]): FlowRow[] => v.map((n, i) => ({ d: `2026-11-${String(i + 1).padStart(2, '0')}`, net: n * ty }));

test('strong day needs both the floor and 2× the usual size', () => {
  const calm = [100, -200, 150, -100, 200, -150, 100, -200];
  assert.equal(assessForeign(mk([...calm, -1500]))!.strong, true);
  assert.equal(assessForeign(mk([...calm, -1500]))!.side, 'SELL');
  assert.equal(assessForeign(mk([...calm, 900]))!.strong, false); // below 1000 tỷ floor
  assert.equal(assessForeign(mk([900, -800, 900, -900, 800, -900, 900, -800, 1200]))!.strong, false); // usual market
});

test('streak is flagged at 5 and 10 sessions only, with enough size', () => {
  const s5 = assessForeign(mk([100, -600, -600, -600, -600, -600]))!;
  assert.equal(s5.streak, 5);
  assert.equal(s5.streakAlert, true);
  assert.equal(assessForeign(mk([100, -600, -600, -600, -600, -600, -600]))!.streakAlert, false); // day 6
  assert.equal(assessForeign(mk([100, -100, -100, -100, -100, -100]))!.streakAlert, false); // too small
});

test("today's row is used only after 15:30 Vietnam time", () => {
  const rows = mk([1, 2]); // 01 and 02 Nov
  assert.equal(finalRows(rows, Date.parse('2026-11-02T03:00:00Z')).length, 1); // 10:00 VN
  assert.equal(finalRows(rows, Date.parse('2026-11-02T08:31:00Z')).length, 2); // 15:31 VN
});
