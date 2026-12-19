import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { useMarket } from './hooks/useMarket';
import { useAi } from './hooks/useAi';
import { usePWAInstall } from './hooks/usePWAInstall';
import { Header, BottomNav, type Tab } from './components/Header';
import { RegimeBanner } from './components/RegimeBanner';
import { CapitalFlow } from './components/CapitalFlow';
import { LiquidityCompass, MarketBoard, YieldCurveCard } from './components/MarketBoard';
import { AiCard } from './components/AiCard';
import { QaDrawer } from './components/QaDrawer';
import { SettingsModal } from './components/SettingsModal';
import { InstallSmartBar, IosInstallGuide } from './components/InstallAppButton';
import { EconomicCalendar, NextRedNewsChip } from './components/EconomicCalendar';
import { IndicatorSheet, PatternLibrary } from './components/Learn';
import { NotifyModal } from './components/NotifyModal';
import { FedCycle } from './components/FedCycle';
import { VietnamPanel } from './components/VietnamPanel';
import { TrackRecord } from './components/TrackRecord';
import { useStatic } from './hooks/useStatic';
import { GoldChip, GoldDesk, useGoldRead } from './components/GoldDesk';

const ChartLab = lazy(() => import('./components/ChartLab'));

/** Mount children only when scrolled near (keeps the chart library out of first paint) */
function LazyMount({ id, children, minH = 520 }: { id: string; children: ReactNode; minH?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [show, setShow] = useState(() => location.hash === `#${id}`);
  useEffect(() => {
    if (show || !ref.current) return;
    const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) setShow(true); }, { rootMargin: '600px' });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [show]);
  return (
    <div ref={ref} id={show ? undefined : id} className="scroll-mt-20" style={show ? undefined : { minHeight: minH }}>
      {show ? children : <div className="glass h-full rounded-2xl" style={{ minHeight: minH }} />}
    </div>
  );
}

function Skeleton() {
  return (
    <div className="space-y-3">
      <div className="skeleton h-64 rounded-2xl" />
      <div className="skeleton h-48 rounded-2xl" />
    </div>
  );
}

export default function App() {
  const m = useMarket();
  const ai = useAi(m.state, m.regime1d);
  const pwa = usePWAInstall();
  const fed = useStatic('fed');
  const history = useStatic('history');
  const goldRead = useGoldRead(useStatic('gold'), m.state);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [qaOpen, setQaOpen] = useState(false);
  const [tab, setTab] = useState<Tab>('overview');
  const [infoId, setInfoId] = useState<string | null>(null);
  const [notifyOpen, setNotifyOpen] = useState(false);

  const { offlineReady: [offlineReady, setOfflineReady] } = useRegisterSW({
    onRegisteredSW(_url, reg) {
      // check for new versions hourly
      if (reg) setInterval(() => void reg.update(), 3600_000);
    },
  });
  useEffect(() => { if (offlineReady) { const t = setTimeout(() => setOfflineReady(false), 4000); return () => clearTimeout(t); } }, [offlineReady, setOfflineReady]);

  // deep links from manifest shortcuts (#ai, #markets)
  useEffect(() => {
    const h = location.hash.replace('#', '');
    if (h === 'ai' || h === 'markets' || h === 'calendar' || h === 'chart') setTab(h);
    else if (['gold', 'fed', 'vietnam', 'track'].includes(h)) setTimeout(() => document.getElementById(h)?.scrollIntoView({ block: 'start' }), 1500);
  }, []);

  const go = useCallback((t: Tab) => {
    setTab(t);
    const el = document.getElementById(t === 'overview' ? 'top' : t);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  useEffect(() => {
    if (tab !== 'overview') document.getElementById(tab)?.scrollIntoView({ block: 'start' });
  }, [m.state != null]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="min-h-dvh pb-24 md:pb-8">
      <Header state={m.state} regime={m.regime1d} loading={m.loading} online={m.online}
        onRefresh={m.refresh} onSettings={() => setSettingsOpen(true)} onNotify={() => setNotifyOpen(true)} pwa={pwa} />

      <main id="top" className="mx-auto max-w-7xl scroll-mt-20 space-y-5 px-3 pt-3 sm:px-5 sm:pt-5">
        {!m.state || !m.regime ? <Skeleton /> : (
          <>
            <NextRedNewsChip events={m.state.snapshot.calendar?.events} onClick={() => go('calendar')} />
            <GoldChip read={goldRead} onClick={() => document.getElementById('gold')?.scrollIntoView({ behavior: 'smooth' })} />

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 [&>*]:min-w-0">
              <div className="space-y-4 lg:col-span-7">
                <RegimeBanner r={m.regime} horizon={m.horizon} setHorizon={m.setHorizon} timeline={m.timeline} />
                <CapitalFlow r={m.regime} />
              </div>
              <div className="scroll-mt-20 space-y-4 lg:col-span-5" id="ai">
                <AiCard ai={ai} onOpenSettings={() => setSettingsOpen(true)} onAsk={() => setQaOpen(true)} />
                {m.state.snapshot.curve && <YieldCurveCard curve={m.state.snapshot.curve} />}
              </div>
            </div>

            <LiquidityCompass snapshot={m.state.snapshot} horizon={m.horizon} onInfo={setInfoId} />

            <LazyMount id="chart">
              <Suspense fallback={<div className="glass skeleton rounded-2xl" style={{ minHeight: 520 }} />}>
                <ChartLab snapshot={m.state.snapshot} fed={fed} />
              </Suspense>
            </LazyMount>

            <GoldDesk read={goldRead} state={m.state} regime={m.regime1d!} hasKey={ai.hasKey}
              onOpenSettings={() => setSettingsOpen(true)} onNotify={() => setNotifyOpen(true)} />

            <FedCycle fed={fed} events={m.state.snapshot.calendar?.events} />

            <div id="markets" className="scroll-mt-20">
              <MarketBoard snapshot={m.state.snapshot} horizon={m.horizon} onInfo={setInfoId} />
            </div>

            <VietnamPanel snapshot={m.state.snapshot} onNotify={() => setNotifyOpen(true)} />

            <EconomicCalendar calendar={m.state.snapshot.calendar} onNotify={() => setNotifyOpen(true)} />

            <PatternLibrary quotes={m.state.snapshot.quotes} onLearn={setInfoId} />

            <TrackRecord history={history} />

            {m.state.errors.length > 0 && (
              <details className="text-[11px] text-slate-500">
                <summary className="cursor-pointer">Trạng thái nguồn dữ liệu ({m.state.errors.length} cảnh báo)</summary>
                <ul className="mt-1 list-disc pl-5">{m.state.errors.map((e) => <li key={e}>{e}</li>)}</ul>
              </details>
            )}

            <footer className="border-t border-slate-800 pt-4 pb-2 text-center text-[11px] leading-relaxed text-slate-600">
              Dữ liệu: Yahoo Finance · US Treasury · FRED · CoinGecko · Gold-API · VNDirect · Vietcombank · PNJ · State Street (GLD) · SSE · CFTC · ForexFactory. Có thể trễ 15 phút.
              <br />FlowRadar AI chỉ mang tính tham khảo, không phải khuyến nghị đầu tư.
            </footer>
          </>
        )}
      </main>

      <button
        onClick={() => setQaOpen(true)}
        className="fixed right-5 bottom-6 z-30 hidden h-12 items-center gap-2 rounded-full bg-gradient-to-r from-teal-400 to-sky-500 px-5 text-sm font-bold text-slate-950 shadow-xl shadow-teal-500/20 md:flex"
      >
        💬 Hỏi đáp vĩ mô
      </button>

      <BottomNav tab={tab} onTab={go} onAsk={() => setQaOpen(true)} onSettings={() => setSettingsOpen(true)} />
      <InstallSmartBar pwa={pwa} />
      <IosInstallGuide pwa={pwa} />
      <NotifyModal open={notifyOpen} onClose={() => setNotifyOpen(false)} />
      <IndicatorSheet id={infoId} quote={infoId ? m.state?.snapshot.quotes[infoId] : undefined} onClose={() => setInfoId(null)} />
      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} onSaved={ai.onKeyChanged} />
      <QaDrawer open={qaOpen} onClose={() => setQaOpen(false)} state={m.state} regime={m.regime1d} hasKey={ai.hasKey}
        onOpenSettings={() => { setQaOpen(false); setSettingsOpen(true); }} />

      {offlineReady && (
        <div className="fixed inset-x-0 top-16 z-50 mx-auto w-fit rounded-full border border-teal-400/30 bg-slate-900 px-4 py-2 text-xs text-teal-200 shadow-xl fade-in">
          ✅ Sẵn sàng dùng offline
        </div>
      )}
    </div>
  );
}
