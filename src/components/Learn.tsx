import { useEffect, useMemo, useState } from 'react';
import type { Quote } from '../types';
import { GUIDES } from '../data/indicatorGuide';
import { evaluatePatterns } from '../engine/patterns';
import { BY_ID } from '../services/marketDataService';
import { Sparkline } from './Sparkline';
import { changeLabel, priceLabel } from '../utils/format';

const TONE = {
  good: 'bg-emerald-400/15 text-emerald-300',
  neutral: 'bg-slate-400/10 text-slate-300',
  warn: 'bg-amber-400/15 text-amber-300',
  bad: 'bg-rose-400/15 text-rose-300',
};

/** Bottom sheet: "Chỉ số này nói lên điều gì?" */
export function IndicatorSheet({ id, quote, onClose }: { id: string | null; quote?: Quote; onClose: () => void }) {
  useEffect(() => {
    if (!id) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [id, onClose]);
  if (!id) return null;
  const g = GUIDES[id];
  const inst = BY_ID[id];
  if (!g || !inst) return null;
  const spark = quote?.spark ?? [];
  const lo = Math.min(...spark), hi = Math.max(...spark);
  const pctl = quote && spark.length > 2 && hi > lo ? Math.round(((quote.price - lo) / (hi - lo)) * 100) : null;

  return (
    <div className="fixed inset-0 z-[58] flex items-end justify-center bg-black/70 fade-in sm:items-center" onClick={onClose}>
      <div className="glass max-h-[88dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl p-5 pb-8 slide-up sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-slate-600 sm:hidden" />
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-base font-bold text-slate-50">{g.title}</h3>
          <button onClick={onClose} className="text-slate-400" aria-label="Đóng">✕</button>
        </div>

        {quote && (
          <div className="mt-3 flex items-center gap-3 rounded-xl border border-slate-800 bg-slate-950/50 p-3">
            <div className="flex-1">
              <div className="text-[10px] uppercase tracking-wider text-slate-500">Hiện tại</div>
              <div className="num text-2xl font-bold text-slate-50">{priceLabel(inst, quote)}</div>
              <div className="num text-xs text-slate-400">24H {changeLabel(inst, quote)} · 7N {changeLabel(inst, quote, '7d')}</div>
            </div>
            <div className="text-right">
              <Sparkline data={spark} width={120} height={40} invert={['VIX', 'DXY', 'US10Y', 'US02Y', 'USDTD'].includes(id)} />
              {pctl != null && <div className="mt-1 text-[10px] text-slate-500">Vị trí trong biên 1 tháng: <b className="num text-slate-300">{pctl}%</b></div>}
            </div>
          </div>
        )}
        {quote && g.read && (
          <div className="mt-2 rounded-xl border border-teal-400/30 bg-teal-400/10 p-3 text-sm font-semibold text-teal-100">➜ {g.read(quote.price)}</div>
        )}

        <h4 className="mt-4 text-xs font-bold uppercase tracking-wider text-slate-400">Chỉ số này là gì?</h4>
        <p className="mt-1 text-[13px] leading-relaxed text-slate-300">{g.what}</p>

        <h4 className="mt-4 text-xs font-bold uppercase tracking-wider text-slate-400">Vì sao quan trọng?</h4>
        <ul className="mt-1 space-y-1.5 text-[13px] leading-relaxed text-slate-300">
          {g.why.map((w) => <li key={w} className="flex gap-2"><span className="text-teal-300">▸</span>{w}</li>)}
        </ul>

        {g.levels && (
          <>
            <h4 className="mt-4 text-xs font-bold uppercase tracking-wider text-slate-400">Thang đo</h4>
            <div className="mt-1 space-y-1">
              {g.levels.map((l) => {
                const inRange = quote && matchRange(l.range, quote.price);
                return (
                  <div key={l.range} className={`flex items-center gap-2 rounded-lg p-2 text-xs ${inRange ? 'ring-1 ring-teal-400/60 bg-slate-900' : ''}`}>
                    <span className="num w-16 shrink-0 text-slate-400">{l.range}</span>
                    <span className={`shrink-0 rounded px-1.5 py-0.5 font-semibold ${TONE[l.tone]}`}>{l.label}</span>
                    <span className="flex-1 text-slate-400">{l.note}</span>
                    {inRange && <span className="text-[10px] font-bold text-teal-300">◀ BÂY GIỜ</span>}
                  </div>
                );
              })}
            </div>
          </>
        )}

        <h4 className="mt-4 text-xs font-bold uppercase tracking-wider text-slate-400">Pattern cần nhớ</h4>
        <ul className="mt-1 space-y-1.5 text-[13px] leading-relaxed text-slate-300">
          {g.patterns.map((p) => <li key={p} className="flex gap-2"><span className="text-amber-300">◆</span>{p}</li>)}
        </ul>
      </div>
    </div>
  );
}

function matchRange(range: string, v: number) {
  const n = range.match(/[\d.]+/g)?.map(Number) ?? [];
  if (range.startsWith('<')) return v < n[0];
  if (range.startsWith('>')) return v > n[0];
  return v >= n[0] && v < n[1];
}

const TAG = { 'Cảnh báo': 'text-rose-300 bg-rose-400/10', 'Cơ hội': 'text-emerald-300 bg-emerald-400/10', 'Bối cảnh': 'text-sky-300 bg-sky-400/10' };

export function PatternLibrary({ quotes, onLearn }: { quotes: Record<string, Quote>; onLearn: (id: string) => void }) {
  const list = useMemo(() => evaluatePatterns(quotes).sort((a, b) => Number(b.result.active) - Number(a.result.active)), [quotes]);
  const [open, setOpen] = useState<string | null>(null);
  const active = list.filter((p) => p.result.active).length;
  return (
    <section id="learn" className="glass scroll-mt-20 rounded-2xl p-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-slate-100">📚 Pattern liên thị trường</h2>
          <p className="text-[11px] text-slate-500">Các "công thức" kinh điển đọc dòng tiền — tự kiểm tra trên dữ liệu live</p>
        </div>
        <span className="rounded-full bg-amber-400/10 px-2 py-0.5 text-[11px] font-semibold text-amber-300">{active} pattern đang xuất hiện</span>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
        <span className="text-slate-500">Học nhanh:</span>
        {Object.keys(GUIDES).map((id) => (
          <button key={id} onClick={() => onLearn(id)} className="rounded-md border border-slate-700 px-2 py-0.5 text-slate-300 hover:border-teal-400/50 hover:text-teal-200">
            {BY_ID[id]?.short ?? id} là gì?
          </button>
        ))}
      </div>
      <div className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-2 [&>*]:min-w-0">
        {list.map((p) => (
          <button key={p.id} onClick={() => setOpen(open === p.id ? null : p.id)}
            className={`rounded-xl border p-3 text-left transition ${p.result.active ? 'border-amber-400/50 bg-amber-400/5' : 'border-slate-800 bg-slate-900/40 hover:border-slate-700'}`}>
            <div className="flex items-center gap-2">
              <span className="text-lg leading-none">{p.emoji}</span>
              <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-slate-100">{p.name}</span>
              {p.result.active
                ? <span className="shrink-0 rounded bg-amber-400 px-1.5 py-0.5 text-[9px] font-black text-slate-950">ĐANG XUẤT HIỆN</span>
                : <span className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-semibold ${TAG[p.tag]}`}>{p.tag}</span>}
            </div>
            <div className="mt-1 text-[11px] text-slate-400">📐 {p.recipe}</div>
            <div className="num mt-0.5 text-[10px] break-words text-slate-500">Hiện tại: {p.result.detail}</div>
            {open === p.id && (
              <div className="mt-2 space-y-1 border-t border-slate-800 pt-2 text-xs leading-relaxed fade-in">
                <p className="text-slate-300"><b className="text-slate-100">Ý nghĩa:</b> {p.meaning}</p>
                <p className="text-teal-200"><b>Hành động:</b> {p.action}</p>
              </div>
            )}
          </button>
        ))}
      </div>
    </section>
  );
}
