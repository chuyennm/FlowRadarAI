/**
 * Cross-asset correlation on daily returns (yields: change in bp, everything else: % change).
 * Series are aligned on common dates, so weekends/holidays of one market never create fake moves.
 */
export type Pt = [string | number, number];

const YIELDS = new Set(['US10Y', 'US02Y']);

export function returns(id: string, s: Pt[]): Map<string | number, number> {
  const m = new Map<string | number, number>();
  for (let i = 1; i < s.length; i++) {
    const [t, v] = s[i];
    const p = s[i - 1][1];
    if (!p) continue;
    m.set(t, YIELDS.has(id) ? (v - p) * 100 : (v / p - 1) * 100);
  }
  return m;
}

export function pearson(a: number[], b: number[]): number | null {
  const n = a.length;
  if (n < 8) return null;
  let sa = 0, sb = 0;
  for (let i = 0; i < n; i++) { sa += a[i]; sb += b[i]; }
  const ma = sa / n, mb = sb / n;
  let cov = 0, va = 0, vb = 0;
  for (let i = 0; i < n; i++) { const x = a[i] - ma, y = b[i] - mb; cov += x * y; va += x * x; vb += y * y; }
  return va && vb ? cov / Math.sqrt(va * vb) : null;
}

/** correlation over the last `window` common observations */
export function corrLast(ra: Map<string | number, number>, rb: Map<string | number, number>, window: number): number | null {
  const keys = [...ra.keys()].filter((k) => rb.has(k)).sort((x, y) => (x < y ? -1 : 1)).slice(-window);
  return pearson(keys.map((k) => ra.get(k)!), keys.map((k) => rb.get(k)!));
}

export interface CorrCell { a: string; b: string; short: number | null; long: number | null; broke: boolean }

/** short-window vs long-window correlation matrix; `broke` = relationship changed a lot */
export function corrMatrix(series: Record<string, Pt[]>, ids: string[], short = 30, long = 180): CorrCell[][] {
  const R = Object.fromEntries(ids.filter((id) => series[id]).map((id) => [id, returns(id, series[id])]));
  return ids.map((a) => ids.map((b) => {
    if (!R[a] || !R[b]) return { a, b, short: null, long: null, broke: false };
    if (a === b) return { a, b, short: 1, long: 1, broke: false };
    const s = corrLast(R[a], R[b], short), l = corrLast(R[a], R[b], long);
    return { a, b, short: s, long: l, broke: s != null && l != null && Math.abs(s - l) >= 0.5 };
  }));
}
