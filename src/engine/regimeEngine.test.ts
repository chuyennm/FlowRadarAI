import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateRegime, snapshotHash } from './regimeEngine.ts';
import { decideAiRun, captureLevels } from './aiTrigger.ts';
import type { Quote } from '../types.ts';

const q = (changePct: number, price = 100): Quote => ({
  price, prevClose: price / (1 + changePct / 100), change: 0, changePct, change7d: changePct * 2, spark: [], marketTime: 0, source: 't',
});
const yieldQ = (bps: number, price = 4.5): Quote => ({ ...q(0, price), changePct: bps / 100, change7d: bps / 50 });
const vix = (lvl: number, chg = 0): Quote => ({ ...q(0, lvl), prevClose: lvl - chg });

function market(o: Partial<Record<string, number>>, extra: Record<string, Quote> = {}) {
  const eq = o.eq ?? 0;
  const base: Record<string, Quote> = {
    DXY: q(o.dxy ?? 0), US10Y: yieldQ(o.y10 ?? 0), US02Y: yieldQ(0, 4.2), VIX: vix(o.vix ?? 17, o.vixChg ?? 0),
    USDJPY: q(o.jpy ?? 0), XAU: q(o.gold ?? 0), BRENT: q(o.oil ?? 0), BTC: q(o.btc ?? 0), ETH: q(o.btc ?? 0), USDTD: q(0),
  };
  for (const id of ['SPX', 'NDX', 'BVSP', 'DAX', 'FTSE', 'CAC', 'N225', 'HSI', 'VNI']) base[id] = q(o[id] ?? eq);
  return { ...base, ...extra };
}

test('Cash is King: USD & yields up, everything else down', () => {
  const r = evaluateRegime(market({ dxy: 0.8, y10: 10, vix: 27, eq: -1.8, gold: -1.5, btc: -5 }));
  assert.equal(r.regime, 'CASH_IS_KING');
  assert.equal(r.magnet.id, 'USD');
  assert.ok(r.confidence > 60);
});

test('Risk-off: equities & crypto down, gold up, yields down', () => {
  const r = evaluateRegime(market({ eq: -1.5, btc: -4, gold: 1.5, y10: -8, jpy: -0.8, vixChg: 3 }));
  assert.equal(r.regime, 'RISK_OFF');
});

test('Risk-on: USD down, Nasdaq/BTC/Asia/Europe up', () => {
  const r = evaluateRegime(market({ dxy: -0.5, y10: -2, eq: 1.2, NDX: 1.8, btc: 4, vix: 14, vixChg: -1.5 }));
  assert.equal(r.regime, 'RISK_ON');
});

test('Stagflation: oil, gold, yields up while equities fall', () => {
  const r = evaluateRegime(market({ oil: 4, gold: 1.2, y10: 9, eq: -1.2 }));
  assert.equal(r.regime, 'STAGFLATION');
});

test('Rotation: quiet, divergent tape', () => {
  const r = evaluateRegime(market({ dxy: 0.05, SPX: 0.6, NDX: 0.9, DAX: -0.4, FTSE: -0.3, N225: 0.1, gold: 0.1 }));
  assert.equal(r.regime, 'ROTATION');
  assert.ok(r.leader.id === 'NDX');
});

test('AI throttle: cached unless regime change / shock / stale', () => {
  const m = market({ dxy: 0.8, y10: 10, vix: 27, eq: -1.8, gold: -1.5, btc: -5 });
  const r = evaluateRegime(m);
  const last = {
    id: 'x', createdAt: Date.now() - 3600_000, regime: r.regime, metrics: r.metrics, hash: snapshotHash(r.metrics),
    levels: captureLevels(m), model: 'm', text: '', trigger: '',
  };
  assert.equal(decideAiRun({ hasKey: true, last, regime: r.regime, quotes: m }).run, false);
  assert.equal(decideAiRun({ hasKey: true, last, regime: 'RISK_ON', quotes: m }).run, true);
  const shocked = { ...m, BTC: { ...m.BTC, price: m.BTC.price * 0.95 } };
  const d = decideAiRun({ hasKey: true, last, regime: r.regime, quotes: shocked });
  assert.equal(d.run && d.code, 'shock');
  assert.equal(decideAiRun({ hasKey: true, last: { ...last, createdAt: Date.now() - 5 * 3600_000 }, regime: r.regime, quotes: m }).run, true);
  assert.equal(decideAiRun({ hasKey: false, last, regime: 'RISK_ON', quotes: m }).run, false);
});
