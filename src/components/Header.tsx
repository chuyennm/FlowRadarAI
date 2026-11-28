import { useEffect, useState } from 'react';
import type { MarketState, RegimeResult } from '../types';
import type { usePWAInstall } from '../hooks/usePWAInstall';
import { InstallAppButton } from './InstallAppButton';
import { NotifyButton } from './NotifyModal';
import { ago, dateTime } from '../utils/format';
import { REGIMES, headline } from '../engine/regimeCopy';

const ORIGIN: Record<MarketState['origin'], { label: string; cls: string }> = {
  live: { label: 'LIVE', cls: 'text-emerald-300 bg-emerald-400/10 border-emerald-400/30' },
  server: { label: 'SERVER', cls: 'text-sky-300 bg-sky-400/10 border-sky-400/30' },
  cache: { label: 'CACHE', cls: 'text-amber-300 bg-amber-400/10 border-amber-400/30' },
  bundled: { label: 'OFFLINE', cls: 'text-slate-300 bg-slate-400/10 border-slate-400/30' },
};

export function Header({
  state, regime, loading, online, onRefresh, onSettings, onNotify, pwa,
}: {
  state: MarketState | null; regime: RegimeResult | null; loading: boolean; online: boolean;
  onRefresh: () => void; onSettings: () => void; onNotify: () => void; pwa: ReturnType<typeof usePWAInstall>;
}) {
  const [, tick] = useState(0);
  useEffect(() => { const id = setInterval(() => tick((n) => n + 1), 30_000); return () => clearInterval(id); }, []);
  const o = state ? ORIGIN[online ? state.origin : 'cache'] : null;

  const share = async () => {
    if (!regime) return;
    const c = REGIMES[regime.regime];
    const text = `${c.emoji} FlowRadar: ${c.title} (${c.vi}) · tin cậy ${regime.confidence}%\n➜ ${headline(regime)}`;
    const url = location.href.split('#')[0];
    try {
      if (navigator.share) await navigator.share({ title: 'FlowRadar AI', text, url });
      else { await navigator.clipboard.writeText(`${text}\n${url}`); alert('Đã sao chép nhận định!'); }
    } catch { /* cancelled */ }
  };

  return (
    <header className="safe-top sticky top-0 z-30 border-b border-slate-800/80 bg-[#0B0F19]/85 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center gap-2 px-3 py-2.5 sm:px-5">
        <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="h-8 w-8" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="whitespace-nowrap text-[15px] font-black tracking-tight text-slate-50">FlowRadar<span className="text-teal-300"> AI</span></span>
            {o && <span className={`rounded border px-1.5 py-px text-[9px] font-bold tracking-wider ${o.cls}`}>{o.label}</span>}
          </div>
          {state && (
            <div className="truncate text-[10px] text-slate-500" title={`Snapshot máy chủ: ${dateTime(state.snapshot.generatedAt)}`}>
              Cập nhật {ago(state.freshestAt)} · {dateTime(state.freshestAt)}
              {state.liveSources.length > 0 && ` · ${state.liveSources.join(', ')}`}
            </div>
          )}
        </div>
        <InstallAppButton pwa={pwa} compact />
        <NotifyButton onClick={onNotify} />
        <button onClick={share} className="hidden rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-slate-200 sm:block" aria-label="Chia sẻ" title="Chia sẻ nhận định">
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4" /></svg>
        </button>
        <button onClick={onRefresh} disabled={loading} className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-slate-200" aria-label="Làm mới" title="Làm mới dữ liệu">
          <svg viewBox="0 0 24 24" className={`h-5 w-5 ${loading ? 'animate-spin' : ''}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M21 12a9 9 0 1 1-2.64-6.36L21 8" /><path d="M21 3v5h-5" /></svg>
        </button>
        <button onClick={onSettings} className="hidden rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-slate-200 md:block" aria-label="Cài đặt" title="Cài đặt AI">
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.6 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" /></svg>
        </button>
      </div>
      {!online && (
        <div className="bg-amber-500/10 py-1 text-center text-[11px] font-medium text-amber-300">
          ⚡ Đang offline — hiển thị snapshot đã lưu. Tự cập nhật khi có mạng.
        </div>
      )}
    </header>
  );
}

export type Tab = 'overview' | 'markets' | 'ai' | 'calendar' | 'chart';

export function BottomNav({ tab, onTab, onAsk, onSettings }: { tab: Tab; onTab: (t: Tab) => void; onAsk: () => void; onSettings: () => void }) {
  const item = (active: boolean) => `flex flex-1 flex-col items-center gap-0.5 py-2 text-[10px] font-medium whitespace-nowrap ${active ? 'text-teal-300' : 'text-slate-500'}`;
  return (
    <nav className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-slate-800 bg-[#0B0F19]/95 backdrop-blur-xl md:hidden">
      <div className="flex">
        <button className={item(tab === 'overview')} onClick={() => onTab('overview')}>
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="9" /><path d="m12 12 5-5" strokeLinecap="round" /></svg>Radar
        </button>
        <button className={item(tab === 'markets')} onClick={() => onTab('markets')}>
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M3 17l5-5 4 3 8-8" /><path d="M14 7h6v6" /></svg>Thị trường
        </button>
        <button className={item(tab === 'chart')} onClick={() => onTab('chart')}>
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M3 3v18h18" /><path d="M6 15c3-6 5 2 8-4s4-2 6-4" /><path d="M6 18c3-3 6-1 9-4s3-3 5-3" opacity=".5" /></svg>Biểu đồ
        </button>
        <button className={item(tab === 'ai')} onClick={() => onTab('ai')}>
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"><path d="M12 3l2.2 5.6L20 10l-5.8 1.4L12 17l-2.2-5.6L4 10l5.8-1.4z" /></svg>AI
        </button>
        <button className={item(tab === 'calendar')} onClick={() => onTab('calendar')}>
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="3.5" y="5" width="17" height="15" rx="2" /><path d="M3.5 10h17M8 3v4M16 3v4" /></svg>Lịch tin
        </button>
        <button className={item(false)} onClick={onAsk}>
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" /></svg>Hỏi đáp
        </button>
        <button className={item(false)} onClick={onSettings}>
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" /><circle cx="16" cy="6" r="2" /><circle cx="10" cy="12" r="2" /><circle cx="18" cy="18" r="2" /></svg>Cài đặt
        </button>
      </div>
    </nav>
  );
}
