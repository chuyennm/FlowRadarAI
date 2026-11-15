/** Approximate cash-session hours (local exchange time). Holidays not modelled. */
const HOURS: Record<string, [number, number, number?, number?]> = {
  // [open, close] in minutes from midnight, optional lunch break [start, end]
  SPX: [570, 960], NDX: [570, 960], VIX: [570, 960], BVSP: [600, 1020],
  DAX: [540, 1050], FTSE: [480, 990], CAC: [540, 1050],
  N225: [540, 930, 690, 750], HSI: [570, 960, 720, 780], VNI: [540, 900, 690, 780],
};

export type SessionState = 'open' | 'closed' | 'break' | '24/7';

export function sessionState(id: string, tz: string, now = new Date()): SessionState {
  if (['BTC', 'ETH', 'USDTD'].includes(id)) return '24/7';
  const h = HOURS[id];
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: h ? tz : 'America/New_York', weekday: 'short', hour: 'numeric', minute: 'numeric', hour12: false })
    .formatToParts(now);
  const wd = parts.find((p) => p.type === 'weekday')?.value;
  const hr = Number(parts.find((p) => p.type === 'hour')?.value) % 24;
  const mn = Number(parts.find((p) => p.type === 'minute')?.value);
  const m = hr * 60 + mn;
  if (!h) {
    // FX / futures / rates: ~24/5 (Sun evening → Fri evening New York)
    if (wd === 'Sat') return 'closed';
    if (wd === 'Sun') return m >= 18 * 60 ? 'open' : 'closed';
    if (wd === 'Fri' && m >= 17 * 60) return 'closed';
    return 'open';
  }
  if (wd === 'Sat' || wd === 'Sun') return 'closed';
  if (h[2] != null && m >= h[2] && m < h[3]!) return 'break';
  return m >= h[0] && m < h[1] ? 'open' : 'closed';
}
