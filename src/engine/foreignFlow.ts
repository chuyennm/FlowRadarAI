/**
 * Foreign (khối ngoại) net-flow detector for HOSE. Values in VND.
 *  - strong day: |net| ≥ max(1 000 tỷ, 2 × median |net| of the previous 20 sessions)
 *  - streak: ≥ 5 sessions on the same side with ≥ 2 500 tỷ accumulated (re-flagged every 5 sessions)
 */
export interface FlowRow { d: string; net: number }
export const STRONG_FLOOR = 1_000e9;
export const STREAK_MIN = 5;
export const STREAK_SUM = 2_500e9;

export interface ForeignSignal {
  d: string;
  net: number;
  side: 'BUY' | 'SELL';
  strong: boolean;
  /** |net| relative to the median of the previous 20 sessions */
  ratio: number | null;
  /** largest same-side day within how many sessions (incl. today) */
  biggestIn: number;
  streak: number;
  streakSum: number;
  streakAlert: boolean;
  sum5: number;
  sum20: number;
}

const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

/** Only sessions that are final: today's row counts after 15:30 Vietnam time */
export function finalRows<T extends FlowRow>(rows: T[], now: number): T[] {
  const vn = new Date(now + 7 * 3600_000);
  const today = vn.toISOString().slice(0, 10);
  const closed = vn.getUTCHours() * 60 + vn.getUTCMinutes() >= 15 * 60 + 30;
  return rows.filter((r) => r.d < today || (r.d === today && closed));
}

/** rows sorted oldest → newest; assesses the newest one */
export function assessForeign(rows: FlowRow[]): ForeignSignal | null {
  if (rows.length < 6) return null;
  const last = rows.at(-1)!;
  const prior = rows.slice(-21, -1).map((r) => Math.abs(r.net));
  const med = median(prior);
  const sign = Math.sign(last.net) || 1;
  let biggestIn = 1;
  for (let i = rows.length - 2; i >= 0; i--) {
    if (rows[i].net * sign >= Math.abs(last.net)) break;
    biggestIn++;
  }
  let streak = 0, streakSum = 0;
  for (let i = rows.length - 1; i >= 0 && Math.sign(rows[i].net) === sign; i--) { streak++; streakSum += rows[i].net; }
  const sum = (n: number) => rows.slice(-n).reduce((a, r) => a + r.net, 0);
  return {
    d: last.d,
    net: last.net,
    side: sign > 0 ? 'BUY' : 'SELL',
    strong: Math.abs(last.net) >= Math.max(STRONG_FLOOR, 2 * med),
    ratio: med ? Math.abs(last.net) / med : null,
    biggestIn,
    streak,
    streakSum,
    streakAlert: streak >= STREAK_MIN && streak % STREAK_MIN === 0 && Math.abs(streakSum) >= STREAK_SUM,
    sum5: sum(5),
    sum20: sum(20),
  };
}
