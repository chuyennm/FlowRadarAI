import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Group, Horizon, Instrument, Quote, Snapshot, YieldCurve } from '../types';
import { INSTRUMENTS } from '../services/marketDataService';
import { Sparkline } from './Sparkline';
import { changeLabel, dateTime, num, priceLabel, tone } from '../utils/format';
import { sessionState } from '../utils/sessions';
import { GUIDES } from '../data/indicatorGuide';

type OnInfo = (id: string) => void;

/** Instruments where "up" is risk-negative (render rising sparkline in red) */
const INVERT = new Set(['DXY', 'US10Y', 'US02Y', 'VIX', 'USDTD']);

const SESSION_UI = {
  open: { dot: 'bg-emerald-400', label: 'Đang giao dịch' },
  break: { dot: 'bg-amber-400', label: 'Nghỉ trưa' },
  closed: { dot: 'bg-slate-600', label: 'Đóng cửa' },
  '24/7': { dot: 'bg-sky-400', label: '24/7' },
} as const;

function vixLabel(v: number) {
  if (v < 16) return { t: 'Tham lam', c: 'text-emerald-400 bg-emerald-400/10' };
  if (v < 24) return { t: 'Bình thường', c: 'text-slate-300 bg-slate-400/10' };
  if (v < 30) return { t: 'Sợ hãi', c: 'text-amber-400 bg-amber-400/10' };
  return { t: 'Hoảng loạn', c: 'text-rose-400 bg-rose-400/10' };
}

function Extra({ inst, q, quotes }: { inst: Instrument; q: Quote; quotes: Record<string, Quote> }) {
  if (inst.id === 'US10Y' && quotes.US02Y) {
    const s = (q.price - quotes.US02Y.price) * 100;
    return (
      <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${s < 0 ? 'bg-rose-400/10 text-rose-400' : 'bg-slate-400/10 text-slate-300'}`}>
        10Y−2Y <span className="num">{s >= 0 ? '+' : ''}{s.toFixed(0)}bp</span>{s < 0 ? ' · đảo ngược' : ''}
      </span>
    );
  }
  if (inst.id === 'VIX') {
    const l = vixLabel(q.price);
    return <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${l.c}`}>{l.t}</span>;
  }
  if (inst.id === 'USDTD' && q.totalMcapChangePct != null) {
    return (
      <span className="rounded bg-slate-400/10 px-1.5 py-0.5 text-[10px] text-slate-300">
        Tổng vốn hóa <span className={`num ${tone(q.totalMcapChangePct)}`}>{q.totalMcapChangePct >= 0 ? '+' : ''}{q.totalMcapChangePct.toFixed(2)}%</span>
      </span>
    );
  }
  return null;
}

function RangeBar({ q }: { q: Quote }) {
  const lo = q.low52, hi = q.high52;
  if (lo == null || hi == null || hi <= lo) return null;
  const p = Math.min(100, Math.max(0, ((q.price - lo) / (hi - lo)) * 100));
  return (
    <div className="mt-2" title={`52 tuần: ${num(lo)} – ${num(hi)}`}>
      <div className="relative h-1 rounded-full bg-slate-800">
        <div className="absolute -top-[3px] h-2.5 w-[3px] rounded bg-slate-200" style={{ left: `calc(${p}% - 1px)` }} />
      </div>
      <div className="mt-0.5 flex justify-between text-[9px] text-slate-500"><span>52T thấp</span><span>52T cao</span></div>
    </div>
  );
}

function MarketCard({ inst, q, quotes, horizon, onInfo }: { inst: Instrument; q?: Quote; quotes: Record<string, Quote>; horizon: Horizon; onInfo?: OnInfo }) {
  const prev = useRef(q?.price);
  const [flash, setFlash] = useState('');
  useEffect(() => {
    if (q && prev.current != null && q.price !== prev.current) {
      setFlash(q.price > prev.current ? 'flash-up' : 'flash-down');
      const t = setTimeout(() => setFlash(''), 1200);
      prev.current = q.price;
      return () => clearTimeout(t);
    }
    prev.current = q?.price;
  }, [q?.price]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!q) {
    return <div className="glass h-[118px] rounded-xl p-3"><div className="skeleton h-full rounded-lg" /></div>;
  }
  const v = horizon === '1d' ? q.changePct : q.change7d;
  const ss = SESSION_UI[sessionState(inst.id, inst.tz)];
  const hasGuide = !!GUIDES[inst.id] && !!onInfo;
  return (
    <div onClick={hasGuide ? () => onInfo!(inst.id) : undefined} role={hasGuide ? 'button' : undefined}
      className={`glass group relative rounded-xl p-3 transition hover:border-slate-600 ${hasGuide ? 'cursor-pointer' : ''} ${flash}`} title={hasGuide ? 'Bấm để xem giải thích' : inst.hint ?? inst.name}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            {inst.flag && <span className="text-sm leading-none">{inst.flag}</span>}
            <span className="truncate text-[13px] font-bold text-slate-100">{inst.short}</span>
            <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${ss.dot}`} title={ss.label} />
            {q.live && <span className="rounded bg-teal-400/10 px-1 text-[9px] font-bold text-teal-300">LIVE</span>}
            {q.stale && <span className="rounded bg-amber-400/10 px-1 text-[9px] font-bold text-amber-300">CŨ</span>}
            {hasGuide && <span className="grid h-3.5 w-3.5 place-items-center rounded-full border border-slate-600 text-[8px] font-bold text-slate-400 group-hover:border-teal-400 group-hover:text-teal-300">i</span>}
          </div>
          <div className="truncate text-[10px] text-slate-500">{inst.name}</div>
        </div>
        <Sparkline data={q.spark} invert={INVERT.has(inst.id)} width={78} height={28} />
      </div>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-x-2 gap-y-1">
        <div className="num min-w-0 text-lg font-semibold text-slate-50">{priceLabel(inst, q)}</div>
        <div className={`num shrink-0 rounded-md px-1.5 py-0.5 text-[13px] font-semibold ${tone(v)} ${v != null && v > 0 ? 'bg-emerald-400/10' : v != null && v < 0 ? 'bg-rose-400/10' : ''}`}>
          {changeLabel(inst, q, horizon)}
        </div>
      </div>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-1 text-[10px] text-slate-500">
        <Extra inst={inst} q={q} quotes={quotes} />
        <span className="ml-auto num">{horizon === '1d' ? `7N ${changeLabel(inst, q, '7d')}` : `24H ${changeLabel(inst, q, '1d')}`}</span>
      </div>
      {inst.group !== 'liquidity' && inst.group !== 'crypto' && <RangeBar q={q} />}
      <div className="pointer-events-none absolute right-2 bottom-1 hidden text-[9px] text-slate-600 group-hover:block">
        {q.source} · {dateTime(q.marketTime)}
      </div>
    </div>
  );
}

export function YieldCurveCard({ curve }: { curve: YieldCurve }) {
  const W = 300, H = 92, P = 18;
  const all = [...curve.today, ...curve.monthAgo].filter(Number.isFinite);
  const min = Math.min(...all) - 0.05, max = Math.max(...all) + 0.05;
  const x = (i: number) => P + (i * (W - 2 * P)) / (curve.tenors.length - 1);
  const y = (v: number) => H - 16 - ((v - min) / (max - min)) * (H - 28);
  const path = (arr: number[]) => arr.map((v, i) => `${i ? 'L' : 'M'}${x(i)},${y(v)}`).join('');
  return (
    <div className="glass rounded-xl p-3">
      <div className="flex items-center justify-between">
        <div className="text-[13px] font-bold text-slate-100">Đường cong lợi suất Mỹ</div>
        <div className="flex gap-3 text-[10px] text-slate-400">
          <span className="flex items-center gap-1"><i className="h-0.5 w-3 bg-teal-300" />Hiện tại</span>
          <span className="flex items-center gap-1"><i className="h-0.5 w-3 border-t border-dashed border-slate-500" />1 tháng trước</span>
        </div>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-1 w-full">
        <path d={path(curve.monthAgo)} fill="none" stroke="#64748B" strokeDasharray="3 3" strokeWidth="1.3" />
        <path d={path(curve.today)} fill="none" stroke="#5EEAD4" strokeWidth="2" />
        {curve.today.map((v, i) => (
          <g key={i}>
            <circle cx={x(i)} cy={y(v)} r="2.5" fill="#5EEAD4" />
            <text x={x(i)} y={y(v) - 6} textAnchor="middle" className="num" fontSize="8" fill="#CBD5E1">{v.toFixed(2)}</text>
            <text x={x(i)} y={H - 3} textAnchor="middle" fontSize="8.5" fill="#64748B">{curve.tenors[i]}</text>
          </g>
        ))}
      </svg>
      <div className="text-[10px] text-slate-500">Nguồn: US Treasury · {dateTime(curve.date)}</div>
    </div>
  );
}

const SECTIONS: { title: string; sub: string; groups: Group[]; cols: string }[] = [
  { title: '🧭 La Bàn Dòng Tiền', sub: 'Core Liquidity Compass', groups: ['liquidity'], cols: 'grid-cols-2 lg:grid-cols-5' },
  { title: '🌎 Châu Mỹ', sub: 'Americas', groups: ['americas'], cols: 'grid-cols-2 lg:grid-cols-3' },
  { title: '🌍 Châu Âu', sub: 'Europe', groups: ['europe'], cols: 'grid-cols-2 lg:grid-cols-3' },
  { title: '🌏 Châu Á – Thái Bình Dương', sub: 'Asia-Pacific', groups: ['asia'], cols: 'grid-cols-2 lg:grid-cols-3' },
  { title: '⛏️ Hàng Hóa Chiến Lược', sub: 'Commodities', groups: ['commodities'], cols: 'grid-cols-2' },
  { title: '🪙 Thị Trường Crypto', sub: 'Digital Assets', groups: ['crypto'], cols: 'grid-cols-2 lg:grid-cols-3' },
];

export function LiquidityCompass({ snapshot, horizon, onInfo }: { snapshot: Snapshot; horizon: Horizon; onInfo?: OnInfo }) {
  const s = SECTIONS[0];
  return (
    <section>
      <SectionHead title={s.title} sub={s.sub} />
      <div className={`grid gap-2 ${s.cols}`}>
        {INSTRUMENTS.filter((i) => i.group === 'liquidity').map((i) => (
          <MarketCard key={i.id} inst={i} q={snapshot.quotes[i.id]} quotes={snapshot.quotes} horizon={horizon} onInfo={onInfo} />
        ))}
      </div>
    </section>
  );
}

function SectionHead({ title, sub, right }: { title: string; sub: string; right?: ReactNode }) {
  return (
    <div className="mb-2 flex items-end justify-between px-0.5">
      <h2 className="text-sm font-bold text-slate-100">{title} <span className="ml-1 text-[11px] font-normal text-slate-500">{sub}</span></h2>
      {right}
    </div>
  );
}

function regionAvg(snapshot: Snapshot, g: Group, h: Horizon) {
  const qs = INSTRUMENTS.filter((i) => i.group === g).map((i) => snapshot.quotes[i.id]).filter(Boolean) as Quote[];
  if (!qs.length) return null;
  return qs.reduce((a, q) => a + ((h === '1d' ? q.changePct : q.change7d) ?? 0), 0) / qs.length;
}

export function MarketBoard({ snapshot, horizon, onInfo }: { snapshot: Snapshot; horizon: Horizon; onInfo?: OnInfo }) {
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3 [&>*]:min-w-0">
        {SECTIONS.slice(1, 4).map((s) => {
          const avg = regionAvg(snapshot, s.groups[0], horizon);
          return (
            <section key={s.title}>
              <SectionHead title={s.title} sub={s.sub}
                right={avg != null && <span className={`num text-xs font-semibold ${tone(avg)}`}>TB {avg >= 0 ? '+' : ''}{avg.toFixed(2)}%</span>} />
              <div className="grid grid-cols-2 gap-2 lg:grid-cols-1">
                {INSTRUMENTS.filter((i) => s.groups.includes(i.group)).map((i) => (
                  <MarketCard key={i.id} inst={i} q={snapshot.quotes[i.id]} quotes={snapshot.quotes} horizon={horizon} onInfo={onInfo} />
                ))}
              </div>
            </section>
          );
        })}
      </div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-5 [&>*]:min-w-0">
        <section className="lg:col-span-2">
          <SectionHead title={SECTIONS[4].title} sub={SECTIONS[4].sub} />
          <div className="grid grid-cols-2 gap-2">
            {INSTRUMENTS.filter((i) => i.group === 'commodities').map((i) => (
              <MarketCard key={i.id} inst={i} q={snapshot.quotes[i.id]} quotes={snapshot.quotes} horizon={horizon} onInfo={onInfo} />
            ))}
          </div>
        </section>
        <section className="lg:col-span-3">
          <SectionHead title={SECTIONS[5].title} sub={SECTIONS[5].sub} />
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {INSTRUMENTS.filter((i) => i.group === 'crypto').map((i) => (
              <MarketCard key={i.id} inst={i} q={snapshot.quotes[i.id]} quotes={snapshot.quotes} horizon={horizon} onInfo={onInfo} />
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
