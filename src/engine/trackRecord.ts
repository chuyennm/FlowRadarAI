/**
 * Track record: "after the engine called regime X, what did assets do over the next N days?"
 * Pure function over history.json rows — runs in the app, zero tokens.
 */
import type { RegimeId } from '../types';

export type HistRow = [string, RegimeId, number, (number | null)[], 'b' | 'l'];
export interface History {
  v: number;
  updatedAt: number;
  backfilledAt: number | null;
  assets: string[];
  rows: HistRow[];
  changes: { t: number; from: RegimeId; to: RegimeId }[];
}

/** What each regime's narrative implies for the *next* days (+1 up, −1 down) */
export const EXPECT: Record<RegimeId, Record<string, 1 | -1>> = {
  CASH_IS_KING: { DXY: 1, SPX: -1, XAU: -1, BTC: -1 },
  RISK_OFF: { SPX: -1, XAU: 1, US10Y: -1, BTC: -1 },
  RISK_ON: { SPX: 1, NDX: 1, BTC: 1, DXY: -1 },
  STAGFLATION: { BRENT: 1, XAU: 1, US10Y: 1, SPX: -1 },
  ROTATION: {},
};

export interface AssetStat { avg: number; up: number; n: number }
export interface RegimeStat {
  id: RegimeId;
  days: number;
  assets: Record<string, AssetStat>;
  /** share of (day, asset) pairs moving in the narrative's direction */
  hit: number | null;
  /** same directional bet placed on every day → base rate to beat */
  base: number | null;
  pairs: number;
  /** 2 standard errors of `hit`, using ≈ days / horizon independent observations (overlapping windows) */
  margin: number | null;
  /** hit − base beyond the margin */
  significant: boolean;
}

/** forward move: % for prices, basis points for yields */
function fwd(a: string, p0: number | null, p1: number | null): number | null {
  if (p0 == null || p1 == null || !p0) return null;
  return a === 'US10Y' ? (p1 - p0) * 100 : (p1 / p0 - 1) * 100;
}

export function computeTrackRecord(h: History, horizon: number) {
  const { rows, assets } = h;
  const moves: (number | null)[][] = rows.map((r, i) =>
    i + horizon < rows.length ? assets.map((a, k) => fwd(a, r[3][k], rows[i + horizon][3][k])) : assets.map(() => null),
  );

  const all: Record<string, AssetStat> = {};
  assets.forEach((a, k) => {
    const v = moves.map((m) => m[k]).filter((x): x is number => x != null);
    all[a] = { avg: v.reduce((s, x) => s + x, 0) / (v.length || 1), up: v.filter((x) => x > 0).length / (v.length || 1), n: v.length };
  });

  const ids: RegimeId[] = ['RISK_ON', 'RISK_OFF', 'CASH_IS_KING', 'STAGFLATION', 'ROTATION'];
  const stats: RegimeStat[] = ids.map((id) => {
    const idx = rows.map((r, i) => (r[1] === id ? i : -1)).filter((i) => i >= 0);
    const st: Record<string, AssetStat> = {};
    assets.forEach((a, k) => {
      const v = idx.map((i) => moves[i][k]).filter((x): x is number => x != null);
      st[a] = { avg: v.reduce((s, x) => s + x, 0) / (v.length || 1), up: v.filter((x) => x > 0).length / (v.length || 1), n: v.length };
    });
    const exp = Object.entries(EXPECT[id]);
    let ok = 0, pairs = 0, baseOk = 0, basePairs = 0;
    for (const [a, sign] of exp) {
      const k = assets.indexOf(a);
      if (k < 0) continue;
      for (const i of idx) { const m = moves[i][k]; if (m != null && m !== 0) { pairs++; if (Math.sign(m) === sign) ok++; } }
      for (const m of moves) { const x = m[k]; if (x != null && x !== 0) { basePairs++; if (Math.sign(x) === sign) baseOk++; } }
    }
    const hit = pairs ? ok / pairs : null;
    const base = basePairs ? baseOk / basePairs : null;
    const nEff = Math.max(1, idx.length / horizon);
    const margin = pairs ? 2 * Math.sqrt(0.25 / nEff) : null;
    return {
      id, days: idx.length, assets: st, pairs, hit, base, margin,
      significant: hit != null && base != null && margin != null && Math.abs(hit - base) > margin,
    };
  });

  return { stats, all, from: rows[0]?.[0], to: rows.at(-1)?.[0], liveDays: rows.filter((r) => r[4] === 'l').length };
}

/** Run-length episodes for the timeline strip */
export function episodes(rows: HistRow[]) {
  const out: { id: RegimeId; from: string; to: string; days: number }[] = [];
  for (const r of rows) {
    const last = out.at(-1);
    if (last && last.id === r[1]) { last.to = r[0]; last.days++; } else out.push({ id: r[1], from: r[0], to: r[0], days: 1 });
  }
  return out;
}
