/**
 * Deterministic multi-timeframe technical read for gold (XAU/USD) — zero tokens.
 * Day / week / month only (on purpose: no scalping timeframes).
 * Produces trend vs range, volatility, support/resistance, conditional scenarios and anomalies.
 * These are rule-based scenarios, not advice.
 */
export type Bar = [string, number, number, number, number]; // [date, o, h, l, c]
export interface GoldData { v: number; updatedAt: number; d: Bar[]; w: Bar[]; m: Bar[] }

export type Trend = 'UP' | 'DOWN' | 'RANGE';
export interface Level { price: number; touches: number }
export interface TfRead {
  tf: 'D' | 'W' | 'M';
  trend: Trend;
  strength: 'mạnh' | 'vừa' | 'yếu';
  adx: number;
  rsi: number;
  atr: number;
  ema20: number;
  ema50: number;
  close: number;
  /** 20-bar high/low and where price sits inside it (0 = low, 1 = high) */
  hi20: number;
  lo20: number;
  pos: number;
  supports: Level[];
  resistances: Level[];
  /** previous completed bar */
  prev: { high: number; low: number; close: number };
}

export interface Scenario {
  side: 'BUY' | 'SELL';
  name: string;
  zone: [number, number];
  stop: number;
  target: number;
  rr: number;
  /** price already inside the zone */
  inZone: boolean;
  note: string;
}

export type Stance = 'IN_ZONE' | 'WAIT' | 'STAND_ASIDE';
export interface GoldRead {
  price: number;
  d: TfRead;
  w: TfRead;
  m: TfRead;
  stance: Stance;
  stanceText: string;
  scenarios: Scenario[];
  anomalies: { level: 'high' | 'info'; text: string }[];
  dayMove: number;
  dayMoveAtr: number;
}

const last = <T>(a: T[]) => a[a.length - 1];

export function ema(v: number[], n: number): number[] {
  const k = 2 / (n + 1);
  const out: number[] = [];
  v.forEach((x, i) => out.push(i ? x * k + out[i - 1] * (1 - k) : x));
  return out;
}

/** Wilder ATR, ADX and directional indicators */
export function atrAdx(bars: Bar[], n = 14) {
  let atr = 0, pdm = 0, mdm = 0, adx = 0, count = 0, dxSum = 0, pdi = 0, mdi = 0;
  for (let i = 1; i < bars.length; i++) {
    const [, , h, l] = bars[i];
    const [, , ph, pl, pc] = bars[i - 1];
    const tr = Math.max(h - l, Math.abs(h - pc), Math.abs(l - pc));
    const up = h - ph, dn = pl - l;
    const p = up > dn && up > 0 ? up : 0;
    const m = dn > up && dn > 0 ? dn : 0;
    if (i <= n) { atr += tr / n; pdm += p / n; mdm += m / n; }
    else { atr = (atr * (n - 1) + tr) / n; pdm = (pdm * (n - 1) + p) / n; mdm = (mdm * (n - 1) + m) / n; }
    if (i >= n && atr) {
      pdi = (100 * pdm) / atr;
      mdi = (100 * mdm) / atr;
      const dx = pdi + mdi ? (100 * Math.abs(pdi - mdi)) / (pdi + mdi) : 0;
      count++;
      if (count <= n) { dxSum += dx; adx = dxSum / count; } else adx = (adx * (n - 1) + dx) / n;
    }
  }
  return { atr, adx, pdi, mdi };
}

export function rsi(v: number[], n = 14): number {
  let g = 0, l = 0;
  for (let i = 1; i < v.length; i++) {
    const d = v[i] - v[i - 1];
    const up = Math.max(d, 0), dn = Math.max(-d, 0);
    if (i <= n) { g += up / n; l += dn / n; } else { g = (g * (n - 1) + up) / n; l = (l * (n - 1) + dn) / n; }
  }
  return l ? 100 - 100 / (1 + g / l) : 100;
}

/** Swing highs/lows (k bars each side), clustered when closer than `tol` */
export function swingLevels(bars: Bar[], tol: number, k = 3, lookback = 150): Level[] {
  const b = bars.slice(-lookback);
  const pts: number[] = [];
  for (let i = k; i < b.length - k; i++) {
    const win = b.slice(i - k, i + k + 1);
    if (b[i][2] === Math.max(...win.map((x) => x[2]))) pts.push(b[i][2]);
    if (b[i][3] === Math.min(...win.map((x) => x[3]))) pts.push(b[i][3]);
  }
  pts.sort((x, y) => x - y);
  const out: Level[] = [];
  let group: number[] = [];
  const flush = () => { if (group.length) out.push({ price: group.reduce((s, x) => s + x, 0) / group.length, touches: group.length }); group = []; };
  for (const p of pts) {
    if (group.length && p - group[0] > tol) flush();
    group.push(p);
  }
  flush();
  return out;
}

export function readTf(tf: TfRead['tf'], bars: Bar[], price: number): TfRead {
  const closes = bars.map((x) => x[4]);
  const ema20 = last(ema(closes, 20));
  const ema50 = last(ema(closes, 50));
  const { atr, adx, pdi, mdi } = atrAdx(bars);
  const close = last(closes);
  let trend: Trend = 'RANGE';
  if (adx >= 23 && pdi > mdi && price > ema50) trend = 'UP';
  else if (adx >= 23 && mdi > pdi && price < ema50) trend = 'DOWN';
  else if (adx >= 18 && price > ema20 && ema20 > ema50) trend = 'UP';
  else if (adx >= 18 && price < ema20 && ema20 < ema50) trend = 'DOWN';
  const strength = trend === 'RANGE' ? (adx < 15 ? 'mạnh' : 'vừa') : adx >= 30 ? 'mạnh' : adx >= 23 ? 'vừa' : 'yếu';
  const win = bars.slice(-21, -1);
  const hi20 = Math.max(...win.map((x) => x[2]));
  const lo20 = Math.min(...win.map((x) => x[3]));
  const levels = swingLevels(bars, atr * 0.6);
  const prevBar = bars[bars.length - 2];
  return {
    tf, trend, strength, adx, atr, ema20, ema50, close,
    rsi: rsi(closes),
    hi20, lo20,
    pos: hi20 > lo20 ? Math.min(1, Math.max(0, (price - lo20) / (hi20 - lo20))) : 0.5,
    supports: levels.filter((l) => l.price < price - atr * 0.15).sort((a, b) => b.price - a.price).slice(0, 3),
    resistances: levels.filter((l) => l.price > price + atr * 0.15).sort((a, b) => a.price - b.price).slice(0, 3),
    prev: { high: prevBar[2], low: prevBar[3], close: prevBar[4] },
  };
}

function scenario(side: 'BUY' | 'SELL', name: string, edge: number, target: number | null, d: TfRead, price: number, note: string): Scenario {
  const a = d.atr;
  const buy = side === 'BUY';
  const zone: [number, number] = buy ? [edge - 0.25 * a, edge + 0.35 * a] : [edge - 0.35 * a, edge + 0.25 * a];
  const stop = buy ? zone[0] - a : zone[1] + a;
  const mid = (zone[0] + zone[1]) / 2;
  const risk = Math.abs(mid - stop);
  // no opposing level on the chart → use 2R as the reference target
  const tgt = target != null && (buy ? target > mid + 0.5 * a : target < mid - 0.5 * a) ? target : buy ? mid + 2 * risk : mid - 2 * risk;
  return { side, name, zone, stop, target: tgt, rr: Math.abs(tgt - mid) / risk, inZone: price >= zone[0] && price <= zone[1], note };
}

function plan(d: TfRead, w: TfRead, price: number): Scenario[] {
  const a = d.atr;
  const sup = (from: number) => d.supports.find((l) => l.price < from)?.price;
  const res = (from: number) => d.resistances.find((l) => l.price > from)?.price;
  const buyPullback = () => {
    // nearest of: swing support or the 20-day average, whichever is closer below price
    const cands = [sup(price), d.ema20 < price ? d.ema20 : undefined, d.lo20 < price ? d.lo20 : undefined].filter((x): x is number => x != null);
    const edge = cands.length ? Math.max(...cands) : price - 1.5 * a;
    return scenario('BUY', 'Mua khi giá điều chỉnh về hỗ trợ', edge, res(price) ?? null, d, price, 'Chỉ khi giá về vùng và có nến ngày đóng cửa giữ được vùng; đóng cửa dưới vùng dừng lỗ = kịch bản sai.');
  };
  const sellRally = () => {
    const cands = [res(price), d.ema20 > price ? d.ema20 : undefined, d.hi20 > price ? d.hi20 : undefined].filter((x): x is number => x != null);
    const edge = cands.length ? Math.min(...cands) : price + 1.5 * a;
    return scenario('SELL', 'Bán khi giá hồi lên kháng cự', edge, sup(price) ?? null, d, price, 'Chỉ khi giá hồi lên vùng và bị từ chối (nến ngày đóng lại dưới vùng); vượt vùng dừng lỗ = kịch bản sai.');
  };
  if (d.trend === 'UP' && w.trend !== 'DOWN') return [buyPullback()];
  if (d.trend === 'DOWN' && w.trend !== 'UP') return [sellRally()];
  if (d.trend === 'RANGE' && w.trend === 'RANGE') {
    return [
      scenario('BUY', 'Mua ở đáy biên đi ngang', d.lo20, d.hi20, d, price, 'Biên vỡ (đóng cửa ngày dưới vùng) thì bỏ, không bình quân giá xuống.'),
      scenario('SELL', 'Bán ở đỉnh biên đi ngang', d.hi20, d.lo20, d, price, 'Biên vỡ (đóng cửa ngày trên vùng) thì bỏ, không bán đuổi ngược.'),
    ];
  }
  // daily disagrees with weekly (or daily ranging inside a weekly trend): only trade with the week
  return [w.trend === 'UP' ? buyPullback() : sellRally()];
}

export interface AnomalyInput {
  /** hours until the next high-impact USD release, if any */
  newsInHours?: number | null;
  newsName?: string;
  /** 30-session correlation between gold and DXY */
  corrDxy?: number | null;
}

export function analyzeGold(data: GoldData, price: number, basis = 1, extra: AnomalyInput = {}): GoldRead {
  // convert futures history to spot levels, and let the live price shape the forming bar
  const adj = (bars: Bar[]): Bar[] => {
    const out = bars.map(([t, o, h, l, c]) => [t, o * basis, h * basis, l * basis, c * basis] as Bar);
    const b = out[out.length - 1];
    out[out.length - 1] = [b[0], b[1], Math.max(b[2], price), Math.min(b[3], price), price];
    return out;
  };
  const daily = adj(data.d);
  const d = readTf('D', daily, price);
  const w = readTf('W', adj(data.w), price);
  const m = readTf('M', adj(data.m), price);
  const scenarios = plan(d, w, price);

  const todayBar = last(daily);
  const dayMove = (price / d.prev.close - 1) * 100;
  const dayMoveAtr = Math.max(todayBar[2] - todayBar[3], Math.abs(price - d.prev.close)) / d.atr;

  const anomalies: GoldRead['anomalies'] = [];
  if (dayMoveAtr >= 1.5) anomalies.push({ level: 'high', text: `Biên độ phiên gấp ${dayMoveAtr.toFixed(1)} lần bình thường (ATR) — dễ quét dừng lỗ, giảm khối lượng.` });
  if (price > d.hi20) anomalies.push({ level: 'high', text: 'Giá vượt đỉnh 20 ngày (breakout lên).' });
  if (price < d.lo20) anomalies.push({ level: 'high', text: 'Giá thủng đáy 20 ngày (breakdown).' });
  if (d.rsi >= 72) anomalies.push({ level: 'info', text: `RSI ngày ${d.rsi.toFixed(0)}: quá mua, không đuổi giá.` });
  if (d.rsi <= 28) anomalies.push({ level: 'info', text: `RSI ngày ${d.rsi.toFixed(0)}: quá bán, không bán đuổi.` });
  if (extra.corrDxy != null && extra.corrDxy > 0.3) anomalies.push({ level: 'info', text: `Vàng và DXY đang đi CÙNG chiều (tương quan ${extra.corrDxy.toFixed(2)}) — quan hệ thường lệ đang lệch.` });
  if (extra.newsInHours != null && extra.newsInHours >= 0 && extra.newsInHours <= 24) {
    anomalies.push({ level: 'high', text: `Tin đỏ USD${extra.newsName ? ` (${extra.newsName})` : ''} sau ~${Math.max(1, Math.round(extra.newsInHours))} giờ — tránh mở lệnh mới sát giờ tin.` });
  }

  const conflict = (d.trend === 'UP' && w.trend === 'DOWN') || (d.trend === 'DOWN' && w.trend === 'UP');
  const middle = d.trend === 'RANGE' && w.trend === 'RANGE' && d.pos > 0.3 && d.pos < 0.7;
  const hit = scenarios.find((s) => s.inZone);
  let stance: Stance = hit ? 'IN_ZONE' : 'WAIT';
  let stanceText = hit
    ? `Giá đang Ở TRONG vùng ${hit.side === 'BUY' ? 'mua' : 'bán'} của kịch bản — chờ nến xác nhận, đặt dừng lỗ trước khi vào.`
    : 'Chưa tới vùng — kiên nhẫn chờ, không đuổi giá.';
  if (conflict) { stance = 'STAND_ASIDE'; stanceText = 'Khung ngày đang ngược khung tuần — ưu tiên đứng ngoài, nếu vào thì khối lượng nhỏ và theo hướng tuần.'; }
  else if (middle) { stance = 'STAND_ASIDE'; stanceText = 'Đi ngang và giá đang ở GIỮA biên — vùng dễ thua nhất, đứng ngoài.'; }
  else if (hit && hit.rr < 1.5) { stance = 'WAIT'; stanceText = 'Giá trong vùng nhưng lời/lỗ dưới 1,5 — không đáng đánh đổi.'; }

  return { price, d, w, m, stance, stanceText, scenarios, anomalies, dayMove, dayMoveAtr };
}

export const TREND_VI: Record<Trend, string> = { UP: 'Xu hướng TĂNG', DOWN: 'Xu hướng GIẢM', RANGE: 'ĐI NGANG' };

/** Compact text for the AI prompt (all numbers come from the engine) */
export function goldPayload(r: GoldRead): string {
  const f = (x: number) => x.toFixed(0);
  const tf = (t: TfRead) => `${t.tf}: ${t.trend}(${t.strength}) ADX ${f(t.adx)} RSI ${f(t.rsi)} ATR ${f(t.atr)} EMA20 ${f(t.ema20)} EMA50 ${f(t.ema50)} range20 ${f(t.lo20)}-${f(t.hi20)} S ${t.supports.map((l) => f(l.price)).join('/') || '-'} R ${t.resistances.map((l) => f(l.price)).join('/') || '-'} prevBar H${f(t.prev.high)} L${f(t.prev.low)} C${f(t.prev.close)}`;
  return [
    `XAUUSD ${r.price.toFixed(1)} day ${r.dayMove.toFixed(2)}% (${r.dayMoveAtr.toFixed(1)}xATR)`,
    tf(r.m), tf(r.w), tf(r.d),
    `Engine stance=${r.stance}: ${r.stanceText}`,
    ...r.scenarios.map((s) => `Scenario ${s.side} zone ${f(s.zone[0])}-${f(s.zone[1])} stop ${f(s.stop)} target ${f(s.target)} RR ${s.rr.toFixed(1)}`),
    `Anomalies: ${r.anomalies.map((a) => a.text).join(' | ') || 'none'}`,
  ].join('\n');
}
