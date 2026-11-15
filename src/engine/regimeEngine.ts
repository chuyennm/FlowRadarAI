/**
 * FlowRadar deterministic regime engine — zero tokens, runs in < 1ms on the client.
 *
 * Every condition is scored with a *degree* in [0,1] (how far the move exceeds a noise
 * threshold) instead of a brittle boolean, so the verdict is stable around the edges and
 * the UI can show exactly which signals confirmed it.
 */
import type {
  FlowBucket,
  Horizon,
  Metrics,
  Quote,
  RegimeId,
  RegimeResult,
  RegimeScore,
  SignalCheck,
} from '../types';

type Quotes = Record<string, Quote | undefined>;

/** Equity composite weights (sum = 1): US 45% · Europe 25% · Asia 30% */
export const EQUITY_WEIGHTS: Record<string, number> = {
  SPX: 0.25, NDX: 0.15, BVSP: 0.05,
  DAX: 0.1, FTSE: 0.08, CAC: 0.07,
  N225: 0.12, HSI: 0.1, VNI: 0.08,
};
const REGION: Record<string, string[]> = {
  americas: ['SPX', 'NDX', 'BVSP'],
  europe: ['DAX', 'FTSE', 'CAC'],
  asia: ['N225', 'HSI', 'VNI'],
};

/** 1-day noise thresholds (≈ ⅓ of a typical daily σ). Yields in percentage points. */
const EPS_1D = {
  dxy: 0.15, yield: 0.02, eq: 0.3, gold: 0.35, oil: 0.9, btc: 1.2, jpy: 0.25, vix: 1.0,
};
/** Typical daily σ used to normalise the capital-flow buckets */
const VOL_1D = { USD: 0.45, UST: 0.55, GOLD: 1.1, EQ: 0.9, CRYPTO: 3.0 };
const UST_DURATION = 8.5; // ≈ modified duration of the 10Y note

const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
const up = (x: number, eps: number) => clamp(x / eps);
const down = (x: number, eps: number) => clamp(-x / eps);
const flatOrDown = (x: number, eps: number) => clamp(1 - x / eps);

function mv(q: Quote | undefined, h: Horizon): number {
  if (!q) return 0;
  const v = h === '1d' ? q.changePct : q.change7d;
  return Number.isFinite(v as number) ? (v as number) : 0;
}

function weighted(quotes: Quotes, ids: string[], h: Horizon): number {
  let s = 0, w = 0;
  for (const id of ids) {
    const q = quotes[id];
    if (!q) continue;
    const wt = EQUITY_WEIGHTS[id] ?? 1;
    s += mv(q, h) * wt;
    w += wt;
  }
  return w ? s / w : 0;
}

export function computeMetrics(quotes: Quotes, h: Horizon = '1d'): Metrics {
  const eqIds = Object.keys(EQUITY_WEIGHTS);
  return {
    dxy: mv(quotes.DXY, h),
    us10yBps: mv(quotes.US10Y, h) * 100,
    us02yBps: mv(quotes.US02Y, h) * 100,
    spread10y2y: ((quotes.US10Y?.price ?? 0) - (quotes.US02Y?.price ?? 0)) * 100,
    vix: quotes.VIX?.price ?? 18,
    vixChg: quotes.VIX ? quotes.VIX.price - (h === '1d' ? quotes.VIX.prevClose : quotes.VIX.price / (1 + (quotes.VIX.change7d ?? 0) / 100)) : 0,
    usdjpy: mv(quotes.USDJPY, h),
    equities: weighted(quotes, eqIds, h),
    americas: weighted(quotes, REGION.americas, h),
    europe: weighted(quotes, REGION.europe, h),
    asia: weighted(quotes, REGION.asia, h),
    nasdaq: mv(quotes.NDX, h),
    gold: mv(quotes.XAU, h),
    oil: mv(quotes.BRENT, h),
    btc: mv(quotes.BTC, h),
    eth: mv(quotes.ETH, h),
    usdtD: mv(quotes.USDTD, h),
  };
}

const f = (x: number, d = 2, unit = '%') => `${x >= 0 ? '+' : ''}${x.toFixed(d)}${unit}`;

function score(id: RegimeId, checks: SignalCheck[]): RegimeScore {
  const tw = checks.reduce((a, c) => a + c.weight, 0);
  const s = checks.reduce((a, c) => a + c.weight * c.degree, 0);
  return { id, score: Math.round((s / tw) * 100), checks };
}

export function scoreRegimes(m: Metrics, h: Horizon = '1d'): RegimeScore[] {
  const k = h === '1d' ? 1 : 2.2; // √5 trading days
  const E = Object.fromEntries(Object.entries(EPS_1D).map(([a, b]) => [a, b * k])) as typeof EPS_1D;
  const y10 = m.us10yBps / 100;
  const vixStress = clamp((m.vix - 20) / 4); // 24+ ⇒ 1
  const crypto = 0.7 * m.btc + 0.3 * m.eth;

  const cash = score('CASH_IS_KING', [
    { label: 'DXY ↑', degree: up(m.dxy, E.dxy), value: f(m.dxy), weight: 2 },
    {
      label: 'US10Y ↑ hoặc VIX > 24',
      degree: Math.max(up(y10, E.yield), vixStress),
      value: `${f(m.us10yBps, 1, 'bp')} · VIX ${m.vix.toFixed(1)}`,
      weight: 2,
    },
    { label: 'Chứng khoán toàn cầu ↓', degree: down(m.equities, E.eq), value: f(m.equities), weight: 2 },
    { label: 'Vàng ↓', degree: down(m.gold, E.gold), value: f(m.gold), weight: 1.5 },
    { label: 'BTC ↓', degree: down(m.btc, E.btc), value: f(m.btc), weight: 1.5 },
    { label: 'USDT.D ↑ (tiền rút về stablecoin)', degree: up(m.usdtD, 1.5 * k), value: f(m.usdtD), weight: 0.5 },
  ]);

  const riskOff = score('RISK_OFF', [
    { label: 'Chứng khoán ↓', degree: down(m.equities, E.eq), value: f(m.equities), weight: 2 },
    { label: 'Crypto ↓', degree: down(crypto, E.btc), value: f(crypto), weight: 1.5 },
    { label: 'Vàng ↑', degree: up(m.gold, E.gold), value: f(m.gold), weight: 2 },
    {
      label: 'US10Y ↓ (giá TP tăng) hoặc JPY mạnh lên',
      degree: Math.max(down(y10, E.yield), down(m.usdjpy, E.jpy)),
      value: `${f(m.us10yBps, 1, 'bp')} · USDJPY ${f(m.usdjpy)}`,
      weight: 2,
    },
    { label: 'VIX ↑', degree: up(m.vixChg, E.vix), value: f(m.vixChg, 2, 'đ'), weight: 1 },
  ]);

  const riskOn = score('RISK_ON', [
    { label: 'DXY ↓', degree: down(m.dxy, E.dxy), value: f(m.dxy), weight: 2 },
    { label: 'US10Y ↓ / đi ngang', degree: flatOrDown(y10, E.yield * 2), value: f(m.us10yBps, 1, 'bp'), weight: 1.5 },
    { label: 'Nasdaq ↑', degree: up(m.nasdaq, E.eq * 1.3), value: f(m.nasdaq), weight: 2 },
    { label: 'BTC ↑', degree: up(m.btc, E.btc), value: f(m.btc), weight: 1.5 },
    {
      label: 'Châu Á & Châu Âu ↑',
      degree: (up(m.asia, E.eq) + up(m.europe, E.eq)) / 2,
      value: `Á ${f(m.asia)} · Âu ${f(m.europe)}`,
      weight: 1.5,
    },
    { label: 'VIX thấp / giảm', degree: Math.max(down(m.vixChg, E.vix), clamp((20 - m.vix) / 4)), value: m.vix.toFixed(1), weight: 0.5 },
  ]);

  const stag = score('STAGFLATION', [
    { label: 'Dầu Brent ↑', degree: up(m.oil, E.oil), value: f(m.oil), weight: 2.5 },
    { label: 'Vàng ↑', degree: up(m.gold, E.gold), value: f(m.gold), weight: 1.5 },
    { label: 'US10Y ↑', degree: up(y10, E.yield), value: f(m.us10yBps, 1, 'bp'), weight: 2 },
    { label: 'Chứng khoán ↓', degree: down(m.equities, E.eq), value: f(m.equities), weight: 2 },
  ]);

  const best = Math.max(cash.score, riskOff.score, riskOn.score, stag.score);
  // Rotation = absence of a coherent macro pattern + dispersion across regions
  const dispersion = Math.max(m.americas, m.europe, m.asia) - Math.min(m.americas, m.europe, m.asia);
  const rotation: RegimeScore = {
    id: 'ROTATION',
    score: Math.round(clamp((100 - best) / 100 * 0.8 + clamp(dispersion / (1.2 * k)) * 0.2) * 100),
    checks: [
      { label: 'Không có pha vĩ mô rõ ràng', degree: clamp((70 - best) / 30), value: `điểm cao nhất ${best}`, weight: 2 },
      {
        label: 'Phân hóa giữa các châu lục',
        degree: clamp(dispersion / (1.2 * k)),
        value: `chênh lệch ${dispersion.toFixed(2)}%`,
        weight: 1,
      },
    ],
  };

  return [cash, riskOff, riskOn, stag, rotation];
}

export function computeFlows(m: Metrics, h: Horizon = '1d'): FlowBucket[] {
  const k = h === '1d' ? 1 : 2.2;
  const ust = -UST_DURATION * (m.us10yBps / 100);
  const gold = 0.7 * m.gold + 0.3 * m.oil;
  const crypto = 0.7 * m.btc + 0.3 * m.eth;
  const b = (id: FlowBucket['id'], label: string, sub: string, move: number): FlowBucket => ({
    id, label, sub, move, z: move / (VOL_1D[id] * (id === 'CRYPTO' && h === '7d' ? 2.65 : k)),
  });
  return [
    b('USD', 'Tiền mặt USD', 'DXY', m.dxy),
    b('UST', 'Trái phiếu Mỹ', 'giá ≈ −D×Δ10Y', ust),
    b('GOLD', 'Vàng & Hàng hóa', '70% Vàng · 30% Dầu', gold),
    b('EQ', 'Chứng khoán toàn cầu', '9 chỉ số · 3 châu lục', m.equities),
    b('CRYPTO', 'Crypto', '70% BTC · 30% ETH', crypto),
  ];
}

const ASSET_VOL: Record<string, number> = { XAU: 1.1, BRENT: 2, BTC: 3, ETH: 4 };

export function rankAssets(quotes: Quotes, names: Record<string, string>, h: Horizon) {
  const ids = [...Object.keys(EQUITY_WEIGHTS), 'XAU', 'BRENT', 'BTC', 'ETH'];
  const list = ids
    .filter((id) => quotes[id])
    .map((id) => ({ id, name: names[id] ?? id, move: mv(quotes[id], h), z: mv(quotes[id], h) / (ASSET_VOL[id] ?? 1) }))
    .sort((a, b) => b.z - a.z);
  return list;
}

export function evaluateRegime(
  quotes: Quotes,
  names: Record<string, string> = {},
  h: Horizon = '1d',
): RegimeResult {
  const metrics = computeMetrics(quotes, h);
  const scores = scoreRegimes(metrics, h);
  const macro = scores.filter((s) => s.id !== 'ROTATION').sort((a, b) => b.score - a.score);
  const top = macro[0];
  const second = macro[1];
  const rotation = scores.find((s) => s.id === 'ROTATION')!;

  let regime: RegimeId;
  let confidence: number;
  if (top.score >= 58) {
    regime = top.id;
    confidence = clamp((top.score * 0.8 + (top.score - second.score) * 0.6) / 100, 0.35, 0.97) * 100;
  } else {
    regime = 'ROTATION';
    confidence = clamp((rotation.score * 0.9 + (58 - top.score) * 0.4) / 100, 0.35, 0.92) * 100;
  }

  const flows = computeFlows(metrics, h);
  const magnet = [...flows].sort((a, b) => b.z - a.z)[0];
  const ranked = rankAssets(quotes, names, h);
  const pick = (x?: { id: string; name: string; move: number }) => x ?? { id: '-', name: '-', move: 0 };

  return {
    regime,
    confidence: Math.round(confidence),
    scores: scores.sort((a, b) => b.score - a.score),
    metrics,
    flows,
    magnet,
    leader: pick(ranked[0]),
    laggard: pick(ranked.at(-1)),
    horizon: h,
  };
}

/** Compact, stable fingerprint of the macro state (used for AI cache keys). */
export function snapshotHash(m: Metrics): string {
  const r = (x: number, step: number) => Math.round(x / step) * step;
  return [
    r(m.dxy, 0.2), r(m.us10yBps, 3), r(m.vix, 1), r(m.equities, 0.5),
    r(m.gold, 0.5), r(m.oil, 1), r(m.btc, 1.5), r(m.usdjpy, 0.3),
  ].map((x) => x.toFixed(1)).join('|');
}
