import type { Instrument, Quote } from '../types';

const nf = new Map<number, Intl.NumberFormat>();
export function num(v: number | null | undefined, d = 2): string {
  if (v == null || !Number.isFinite(v)) return '—';
  if (!nf.has(d)) nf.set(d, new Intl.NumberFormat('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }));
  return nf.get(d)!.format(v);
}

export const signed = (v: number | null | undefined, d = 2, unit = '%') =>
  v == null || !Number.isFinite(v) ? '—' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${num(Math.abs(v), d)}${unit}`;

/** Change label: yields in basis points, everything else in % */
export function changeLabel(inst: Instrument, q: Quote, h: '1d' | '7d' = '1d') {
  const v = h === '1d' ? q.changePct : q.change7d;
  if (inst.kind === 'yield') return signed(v == null ? null : v * 100, 1, ' bp');
  return signed(v, 2);
}

export function priceLabel(inst: Instrument, q: Quote) {
  if (inst.kind === 'yield' || inst.kind === 'pct') return `${num(q.price, inst.kind === 'pct' ? 2 : 3)}%`;
  return num(q.price, inst.decimals);
}

export const tone = (v: number | null | undefined, eps = 0.005) =>
  v == null || Math.abs(v) < eps ? 'text-slate-400' : v > 0 ? 'text-emerald-400' : 'text-rose-400';

export function hhmm(t: number) {
  return new Date(t).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false });
}

export function ago(t: number, now = Date.now()) {
  const s = Math.max(0, (now - t) / 1000);
  if (s < 60) return 'vừa xong';
  if (s < 3600) return `${Math.floor(s / 60)} phút trước`;
  if (s < 86400) return `${Math.floor(s / 3600)} giờ trước`;
  return `${Math.floor(s / 86400)} ngày trước`;
}

export function dateTime(t: number) {
  return new Date(t).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', hour12: false });
}
