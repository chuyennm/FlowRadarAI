/**
 * Big-money positioning in gold.
 *  - Physically backed ETFs: daily change in tonnes held = net buying/selling by the fund
 *  - COMEX "Managed Money" (hedge funds / CTAs): weekly net futures position from the CFTC
 * Descriptive only. Back-test Oct 2023 – Dec 2026 (780 sessions, entry one day later): ≥2 funds buying ≥3 sessions
 * came after gold had already risen 2.7% in 5 days; the next 5/10/20 days were statistically no different from random days.
 * Sessions with GLD + GLDM buying ≥8t since 2018 (83): funds kept adding over the next 20 sessions in 61 of 83 cases,
 * gold averaged −0.8% over the next 5. A quarter of option-expiry Fridays had one, against ~3% of other days.
 */
export interface FundsData {
  v: number;
  updatedAt: number;
  /** [yyyy-mm-dd, tonnes held], oldest first */
  etf: Record<string, [string, number][]>;
  /** 90th percentile of the absolute daily change of GLD + GLDM over the last year (tonnes) */
  p90: number;
  /** [yyyy-mm-dd, long contracts, short contracts], oldest first, up to one year */
  cot: [string, number, number][];
  /** last successful fetch per source (us, huaan, cot) */
  okAt?: Record<string, number>;
}

export interface FundDay {
  d: string;
  /** change vs the fund's own previous session; null = holiday or not published yet */
  by: Record<string, number | null>;
  net: number;
}
export interface Consensus {
  side: 'BUY' | 'SELL';
  funds: string[];
  /** shortest run among the agreeing funds */
  sessions: number;
  /** ≥2 funds for ≥3 sessions, or 3 funds for ≥2 sessions → worth a push */
  strong: boolean;
}
export interface FundRead {
  days: FundDay[]; // newest first
  total: number;
  sum7: number;
  sum20: number;
  /** per fund: signed number of consecutive sessions on the same side */
  runs: Record<string, number>;
  consensus: Consensus | null;
  /** latest US session was unusually large (GLD + GLDM, yearly 90th percentile) */
  big: FundDay | null;
}
export interface CotRead { d: string; long: number; short: number; net: number; prevD: string | null; chg: number | null; pos: number; weeks: number }

/** Daily change under 0.05% of holdings = flat (fees are paid in gold, so holdings always drift a little) */
export const FLAT = 0.0005;
/** GLD + GLDM change in one session worth a push (≈8 times a year) */
export const HUGE_T = 8;
/** 1 COMEX contract = 100 troy oz */
export const T_PER_CONTRACT = 0.00311034768;

/** Union of all funds' sessions: US and Shanghai have different holidays and publishing times */
export function fundDays(etf: FundsData['etf']): FundDay[] {
  const ids = Object.keys(etf);
  const chg = ids.map((k) => new Map(etf[k].slice(1).map((r, i) => [r[0], r[1] - etf[k][i][1]] as [string, number])));
  const dates = [...new Set(chg.flatMap((m) => [...m.keys()]))].sort().reverse();
  return dates.map((d) => {
    const by = Object.fromEntries(ids.map((k, j) => [k, chg[j].get(d) ?? null]));
    return { d, by, net: Object.values(by).reduce<number>((a, v) => a + (v ?? 0), 0) };
  });
}

function run(rows: [string, number][]): number {
  let n = 0, dir = 0;
  for (let i = rows.length - 1; i > 0; i--) {
    const c = rows[i][1] / rows[i - 1][1] - 1;
    const s = c >= FLAT ? 1 : c <= -FLAT ? -1 : 0;
    if (!s || (dir && s !== dir)) break;
    dir = s;
    n++;
  }
  return n * dir;
}

/** Third Friday of the month: monthly US option expiry, when share creations jump for settlement reasons */
export function isExpiry(d: string): boolean {
  const x = new Date(`${d}T00:00:00Z`);
  return x.getUTCDay() === 5 && x.getUTCDate() >= 15 && x.getUTCDate() <= 21;
}

export const usNet = (x: FundDay) => (x.by.GLD ?? 0) + (x.by.GLDM ?? 0);

export function assessFunds(data: FundsData): FundRead | null {
  const days = fundDays(data.etf);
  if (!days.length) return null;
  const sum = (n: number) => days.slice(0, n).reduce((a, x) => a + x.net, 0);
  // a fund whose source stopped updating must not vote
  const cut = new Date(Date.parse(days[0].d) - 7 * 86400_000).toISOString().slice(0, 10);
  const runs = Object.fromEntries(Object.entries(data.etf).map(([k, r]) => [k, r.length && r.at(-1)![0] >= cut ? run(r) : 0]));
  let consensus: Consensus | null = null;
  for (const side of ['BUY', 'SELL'] as const) {
    const on = Object.entries(runs).filter(([, v]) => (side === 'BUY' ? v : -v) >= 2);
    if (on.length < 2) continue;
    const len = on.map(([, v]) => Math.abs(v)).sort((a, b) => b - a);
    consensus = { side, funds: on.map(([k]) => k), sessions: len.at(-1)!, strong: len[1] >= 3 || on.length >= 3 };
  }
  const us = days.find((x) => x.by.GLD != null);
  return {
    days, sum7: sum(7), sum20: sum(20), runs, consensus,
    total: Object.values(data.etf).reduce((a, r) => a + (r.at(-1)?.[1] ?? 0), 0),
    big: us && Math.abs(usNet(us)) >= data.p90 ? us : null,
  };
}

export function assessCot(rows: FundsData['cot']): CotRead | null {
  const last = rows.at(-1);
  if (!last) return null;
  const nets = rows.map((r) => r[1] - r[2]);
  const net = nets.at(-1)!;
  // reports are not always exactly 7 days apart: compare with the newest one at least 5 days older
  const cut = new Date(Date.parse(last[0]) - 5 * 86400_000).toISOString().slice(0, 10);
  const prev = rows.filter((r) => r[0] <= cut).at(-1) ?? null;
  const lo = Math.min(...nets), hi = Math.max(...nets);
  return {
    d: last[0], long: last[1], short: last[2], net,
    prevD: prev?.[0] ?? null, chg: prev ? net - (prev[1] - prev[2]) : null,
    pos: hi > lo ? (net - lo) / (hi - lo) : 0.5, weeks: rows.length,
  };
}

const t1 = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}t`;

/** Compact text for the Gemini gold prompt */
export function fundsPayload(data: FundsData | null): string {
  if (!data) return '';
  const f = assessFunds(data), c = assessCot(data.cot);
  const out: string[] = [];
  if (f) {
    out.push(`Quỹ ETF vàng ${Object.keys(data.etf).join('+')} nắm ${f.total.toFixed(0)}t: 7 phiên ${t1(f.sum7)}, 20 phiên ${t1(f.sum20)}; mới→cũ: ${f.days.slice(0, 7).map((x) => `${x.d.slice(5)} ${t1(x.net)}`).join(', ')}`);
    if (f.consensus) out.push(`Đồng thuận: ${f.consensus.funds.join(', ')} cùng ${f.consensus.side === 'BUY' ? 'mua' : 'bán'} ≥${f.consensus.sessions} phiên. Kiểm chứng 2023–2026: tín hiệu này đến sau khi giá đã chạy, không dự báo được giá tiếp theo.`);
    if (f.big) out.push(`Phiên ${f.big.d}: GLD+GLDM ${t1(usNet(f.big))}, lớn bất thường${isExpiry(f.big.d) ? '; trùng ngày đáo hạn quyền chọn nên có thể do kỹ thuật' : ''}`);
  }
  if (c) {
    out.push(`COMEX Managed Money (CFTC ${c.d}): mua ròng ${c.net} hợp đồng${c.chg == null ? '' : `, đổi ${c.chg > 0 ? '+' : ''}${c.chg} so với ${c.prevD}`}, ở ${Math.round(c.pos * 100)}% biên ${c.weeks} báo cáo gần nhất`);
  }
  return out.length ? `--- Quỹ lớn (mô tả, thường đi theo giá) ---\n${out.join('\n')}` : '';
}
