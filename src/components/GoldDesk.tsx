import { useEffect, useMemo, useRef, useState } from 'react';
import type { MarketState, RegimeResult } from '../types';
import { analyzeGold, goldPayload, TREND_VI, type GoldData, type GoldRead, type Scenario, type TfRead } from '../engine/goldAnalysis';
import { corrLast, returns, type Pt } from '../engine/correlation';
import { loadStatic } from '../services/staticData';
import { useStatic } from '../hooks/useStatic';
import { fundsPayload } from '../engine/goldFunds';
import { runGold } from '../services/geminiService';
import { kvGet, kvSet } from '../services/indexedDbCache';
import { newsInfo } from '../data/newsGlossary';
import { GoldFunds } from './GoldFunds';
import { Markdown } from './Markdown';
import { ago, dateTime, num, signed } from '../utils/format';

const p0 = (v: number) => num(v, 0);
const TREND_CLS = { UP: 'text-emerald-300 bg-emerald-400/10 border-emerald-400/30', DOWN: 'text-rose-300 bg-rose-500/10 border-rose-500/30', RANGE: 'text-slate-300 bg-slate-400/10 border-slate-500/30' };
const ARROW = { UP: '▲', DOWN: '▼', RANGE: '↔' };
const TF_NAME = { D: 'Ngày', W: 'Tuần', M: 'Tháng' };

interface Saved { text: string; at: number; price: number; model: string; tokens: number }

/** Shared computation (also used by the top chip) */
export function useGoldRead(data: GoldData | null, state: MarketState | null): GoldRead | null {
  const [corr, setCorr] = useState<number | null>(null);
  useEffect(() => {
    void loadStatic('chart-1d').then((c) => {
      if (!c) return;
      const a = returns('XAU', (c.series.XAU ?? []) as Pt[]), b = returns('DXY', (c.series.DXY ?? []) as Pt[]);
      setCorr(corrLast(a, b, 30));
    });
  }, []);
  return useMemo(() => {
    const q = state?.snapshot.quotes.XAU;
    if (!data || !q) return null;
    const next = state.snapshot.calendar?.events.find((e) => e.country === 'USD' && e.impact === 'High' && e.t > Date.now());
    return analyzeGold(data, q.price, q.basis ?? 1, {
      corrDxy: corr,
      newsInHours: next ? (next.t - Date.now()) / 3600_000 : null,
      newsName: next ? newsInfo(next.title)?.vi ?? next.title : undefined,
    });
  }, [data, state, corr]);
}

export function GoldChip({ read, onClick }: { read: GoldRead | null; onClick: () => void }) {
  if (!read) return null;
  return (
    <button onClick={onClick} className="flex w-full items-center gap-2 rounded-xl border border-amber-400/25 bg-amber-400/5 px-3 py-2 text-left text-xs hover:brightness-110">
      <span className="shrink-0 font-semibold text-amber-300">🥇 Vàng {p0(read.price)}</span>
      <span className="num shrink-0 text-slate-300">
        {(['m', 'w', 'd'] as const).map((k) => <span key={k} className="mr-1.5">{read[k].tf}<span className={read[k].trend === 'UP' ? 'text-emerald-400' : read[k].trend === 'DOWN' ? 'text-rose-400' : 'text-slate-400'}>{ARROW[read[k].trend]}</span></span>)}
      </span>
      <span className="min-w-0 flex-1 truncate text-slate-400">{read.stance === 'IN_ZONE' ? '🎯 Giá đang trong vùng' : read.stance === 'STAND_ASIDE' ? '✋ Đứng ngoài' : '⏳ Chờ về vùng'}</span>
      <span className="shrink-0 text-amber-300">Phân tích →</span>
    </button>
  );
}

function TfCard({ t, price }: { t: TfRead; price: number }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold text-slate-400">Khung {TF_NAME[t.tf]}</span>
        <span className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${TREND_CLS[t.trend]}`}>{ARROW[t.trend]} {TREND_VI[t.trend]} · {t.strength}</span>
      </div>
      <dl className="num mt-2 grid grid-cols-3 gap-1 text-[11px]">
        <div><dt className="text-slate-500">ADX</dt><dd className="text-slate-100">{num(t.adx, 0)}</dd></div>
        <div><dt className="text-slate-500">RSI</dt><dd className={t.rsi >= 70 || t.rsi <= 30 ? 'text-amber-300' : 'text-slate-100'}>{num(t.rsi, 0)}</dd></div>
        <div><dt className="text-slate-500">ATR</dt><dd className="text-slate-100">{p0(t.atr)}</dd></div>
      </dl>
      <div className="num mt-2 space-y-0.5 text-[11px]">
        <div className="text-rose-300">Kháng cự: {t.resistances.map((l) => p0(l.price)).join(' · ') || 'chưa có (vùng giá mới)'}</div>
        <div className="text-emerald-300">Hỗ trợ: {t.supports.map((l) => p0(l.price)).join(' · ') || 'chưa có'}</div>
        <div className="text-slate-500">EMA20 {p0(t.ema20)} · EMA50 {p0(t.ema50)}</div>
      </div>
      {/* where price sits inside the 20-bar range */}
      <div className="mt-2">
        <div className="relative h-1.5 rounded-full bg-gradient-to-r from-emerald-500/40 via-slate-600/40 to-rose-500/40">
          <div className="absolute -top-0.5 h-2.5 w-1 rounded bg-white" style={{ left: `calc(${t.pos * 100}% - 2px)` }} />
        </div>
        <div className="num mt-0.5 flex justify-between text-[9px] text-slate-500"><span>{p0(t.lo20)}</span><span>biên 20 nến{price > t.hi20 ? ' · vượt đỉnh' : price < t.lo20 ? ' · thủng đáy' : ''}</span><span>{p0(t.hi20)}</span></div>
      </div>
    </div>
  );
}

function ScenarioCard({ s, price, onUse }: { s: Scenario; price: number; onUse: () => void }) {
  const buy = s.side === 'BUY';
  const dist = s.inZone ? 0 : (price > s.zone[1] ? s.zone[1] - price : s.zone[0] - price);
  return (
    <div className={`rounded-xl border p-3 ${s.inZone ? 'border-amber-400/60 bg-amber-400/10' : buy ? 'border-emerald-400/25 bg-emerald-400/5' : 'border-rose-500/25 bg-rose-500/5'}`}>
      <div className="flex flex-wrap items-center justify-between gap-1">
        <span className={`text-xs font-bold ${buy ? 'text-emerald-300' : 'text-rose-300'}`}>{buy ? 'KỊCH BẢN MUA' : 'KỊCH BẢN BÁN'} · {s.name}</span>
        <span className="num text-[10px] text-slate-400">{s.inZone ? '🎯 đang trong vùng' : `còn ${signed(dist, 0, ' $')}`}</span>
      </div>
      <div className="num mt-2 grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-4">
        <div><div className="text-slate-500">Vùng chờ</div><div className="text-sm font-bold text-slate-50">{p0(s.zone[0])}–{p0(s.zone[1])}</div></div>
        <div><div className="text-slate-500">Sai nếu qua</div><div className="text-sm font-bold text-rose-300">{p0(s.stop)}</div></div>
        <div><div className="text-slate-500">Mục tiêu</div><div className="text-sm font-bold text-emerald-300">{p0(s.target)}</div></div>
        <div><div className="text-slate-500">Lời : lỗ</div><div className={`text-sm font-bold ${s.rr >= 1.5 ? 'text-slate-50' : 'text-amber-300'}`}>{num(s.rr, 1)} : 1</div></div>
      </div>
      <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">{s.note}</p>
      <button onClick={onUse} className="mt-1.5 text-[11px] text-teal-300 hover:underline">Tính khối lượng cho kịch bản này ↓</button>
    </div>
  );
}

const LS = 'fr_gold_risk';
function RiskCalc({ entry, stop, setEntry, setStop }: { entry: string; stop: string; setEntry: (v: string) => void; setStop: (v: string) => void }) {
  const [cfg, setCfg] = useState<{ bal: string; pct: string }>(() => {
    try { return { bal: '1000', pct: '1', ...JSON.parse(localStorage.getItem(LS) ?? '{}') }; } catch { return { bal: '1000', pct: '1' }; }
  });
  useEffect(() => { try { localStorage.setItem(LS, JSON.stringify(cfg)); } catch { /* ignore */ } }, [cfg]);
  const bal = parseFloat(cfg.bal), pct = parseFloat(cfg.pct), e = parseFloat(entry), s = parseFloat(stop);
  const dist = Math.abs(e - s);
  const risk = (bal * pct) / 100;
  // XAUUSD standard contract: 1 lot = 100 oz → $1 price move = $100 per lot
  const lot = dist > 0 ? risk / (dist * 100) : NaN;
  const field = (label: string, value: string, on: (v: string) => void) => (
    <label className="block text-[10px] text-slate-500">
      {label}
      <input inputMode="decimal" value={value} onChange={(ev) => on(ev.target.value.replace(',', '.'))}
        className="num mt-0.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-slate-100" />
    </label>
  );
  return (
    <div id="gold-risk" className="rounded-xl border border-slate-800 bg-slate-900/50 p-3">
      <div className="text-xs font-bold text-slate-100">🧮 Khối lượng theo rủi ro</div>
      <div className="mt-2 grid grid-cols-2 gap-2">
        {field('Vốn tài khoản ($)', cfg.bal, (v) => setCfg({ ...cfg, bal: v }))}
        {field('Rủi ro mỗi lệnh (%)', cfg.pct, (v) => setCfg({ ...cfg, pct: v }))}
        {field('Giá vào', entry, setEntry)}
        {field('Giá dừng lỗ', stop, setStop)}
      </div>
      <div className="mt-2 rounded-lg bg-slate-950/60 p-2 text-[11px] text-slate-300">
        {Number.isFinite(lot) && risk > 0 ? (
          lot < 0.01 ? (
            <span className="text-amber-300">Dừng lỗ cách {num(dist, 0)}$: ngay cả 0,01 lot đã mất ~{num(dist, 0)}$, vượt mức rủi ro {num(risk, 0)}$. <b>Bỏ qua lệnh này.</b></span>
          ) : (
            <>Tối đa <b className="num text-base text-teal-200">{num(Math.floor(lot * 100) / 100, 2)} lot</b> · nếu dính dừng lỗ mất ~<b className="num">{num(Math.floor(lot * 100) * dist, 0)}$</b> (khoảng cách {num(dist, 0)}$)</>
          )
        ) : 'Nhập giá vào và dừng lỗ.'}
      </div>
      {pct > 2 && <div className="mt-1 text-[11px] text-amber-300">⚠ Rủi ro trên 2% mỗi lệnh: vài lệnh thua liên tiếp là mất phần lớn vốn.</div>}
      <div className="mt-1 text-[10px] text-slate-600">Tính theo hợp đồng chuẩn 1 lot = 100 oz. Kiểm tra lại thông số sàn của bạn; chưa gồm spread, phí, trượt giá.</div>
    </div>
  );
}

const CHECKS = [
  'Giá đã vào đúng vùng chờ (không đuổi giá)',
  'Lệnh cùng hướng khung Tuần',
  'Không có tin đỏ USD trong vài giờ tới',
  'Đã đặt dừng lỗ, khối lượng đúng theo máy tính',
  'Chấp nhận thua lệnh này mà không gỡ ngay',
];

export function GoldDesk({ read, state, regime, hasKey, onOpenSettings, onNotify }: {
  read: GoldRead | null; state: MarketState; regime: RegimeResult; hasKey: boolean; onOpenSettings: () => void; onNotify: () => void;
}) {
  const [ai, setAi] = useState<Saved | null>(null);
  const [stream, setStream] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [entry, setEntry] = useState('');
  const [stop, setStop] = useState('');
  const [checks, setChecks] = useState<boolean[]>(CHECKS.map(() => false));
  const funds = useStatic('gold-funds');
  const abort = useRef<AbortController | null>(null);

  useEffect(() => { void kvGet<Saved>('gold:ai').then((s) => s && setAi(s)); return () => abort.current?.abort(); }, []);
  useEffect(() => {
    const s = read?.scenarios[0];
    if (s && !entry && !stop) { setEntry(((s.zone[0] + s.zone[1]) / 2).toFixed(0)); setStop(s.stop.toFixed(0)); }
  }, [read]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!read) {
    return (
      <section id="gold" className="glass scroll-mt-20 rounded-2xl p-4">
        <h2 className="text-sm font-bold text-slate-100">🥇 Bàn phân tích Vàng</h2>
        <div className="skeleton mt-3 h-40 rounded-xl" />
      </section>
    );
  }

  const analyze = async () => {
    if (!hasKey) { onOpenSettings(); return; }
    abort.current?.abort();
    abort.current = new AbortController();
    setErr(null);
    setStream('');
    try {
      const res = await runGold(state, regime, [goldPayload(read), fundsPayload(funds)].filter(Boolean).join('\n'), setStream, abort.current.signal);
      const saved: Saved = { ...res, at: Date.now(), price: read.price };
      setAi(saved);
      void kvSet('gold:ai', saved);
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setErr((e as Error).message);
    } finally {
      setStream(null);
    }
  };
  const moved = ai ? (read.price / ai.price - 1) * 100 : 0;
  const stale = ai && (Math.abs(moved) >= 1 || Date.now() - ai.at > 24 * 3600_000);
  const stanceCls = read.stance === 'IN_ZONE' ? 'border-amber-400/50 bg-amber-400/10 text-amber-100' : read.stance === 'STAND_ASIDE' ? 'border-rose-500/30 bg-rose-500/10 text-rose-100' : 'border-sky-500/30 bg-sky-500/10 text-sky-100';

  return (
    <section id="gold" className="glass scroll-mt-20 rounded-2xl p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-slate-100">🥇 Bàn phân tích Vàng (XAU/USD) <span className="num ml-1 text-base text-amber-200">{num(read.price, 1)}</span> <span className={`num text-xs ${read.dayMove >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>{signed(read.dayMove, 2)}</span></h2>
          <p className="text-[11px] text-slate-500">Khung Ngày · Tuần · Tháng — cố ý không có khung scalp. Số liệu tính theo quy tắc, không tốn token.</p>
        </div>
        <button onClick={onNotify} className="rounded-lg border border-amber-400/30 px-2.5 py-1.5 text-[11px] font-semibold text-amber-200 hover:bg-amber-400/10">🔔 Báo khi giá tới vùng</button>
      </div>

      <div className={`mt-3 rounded-xl border p-3 text-[13px] font-semibold ${stanceCls}`}>
        {read.stance === 'IN_ZONE' ? '🎯 ' : read.stance === 'STAND_ASIDE' ? '✋ ' : '⏳ '}{read.stanceText}
      </div>
      {read.anomalies.length > 0 && (
        <ul className="mt-2 space-y-1">
          {read.anomalies.map((a) => (
            <li key={a.text} className={`rounded-lg px-2.5 py-1.5 text-[11px] ${a.level === 'high' ? 'bg-rose-500/10 text-rose-200' : 'bg-slate-800/60 text-slate-300'}`}>{a.level === 'high' ? '⚡ ' : 'ℹ️ '}{a.text}</li>
          ))}
        </ul>
      )}

      <div className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-3 [&>*]:min-w-0">
        <TfCard t={read.m} price={read.price} />
        <TfCard t={read.w} price={read.price} />
        <TfCard t={read.d} price={read.price} />
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2 [&>*]:min-w-0">
        <div className="space-y-2">
          {read.scenarios.map((s) => (
            <ScenarioCard key={s.side} s={s} price={read.price} onUse={() => {
              setEntry(((s.zone[0] + s.zone[1]) / 2).toFixed(0)); setStop(s.stop.toFixed(0));
              document.getElementById('gold-risk')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }} />
          ))}
          <div className="num rounded-xl border border-slate-800 bg-slate-900/40 p-2.5 text-[11px] text-slate-400">
            Hôm trước: cao {p0(read.d.prev.high)} · thấp {p0(read.d.prev.low)} — Tuần trước: cao {p0(read.w.prev.high)} · thấp {p0(read.w.prev.low)} — Tháng trước: cao {p0(read.m.prev.high)} · thấp {p0(read.m.prev.low)}
          </div>
        </div>
        <div className="space-y-2">
          <RiskCalc entry={entry} stop={stop} setEntry={setEntry} setStop={setStop} />
          <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3">
            <div className="flex items-center justify-between text-xs font-bold text-slate-100">
              <span>✅ Trước khi bấm lệnh</span>
              <span className={`num text-[11px] ${checks.every(Boolean) ? 'text-emerald-400' : 'text-slate-500'}`}>{checks.filter(Boolean).length}/{CHECKS.length}</span>
            </div>
            <ul className="mt-1.5 space-y-1">
              {CHECKS.map((c, i) => (
                <li key={c}>
                  <label className="flex cursor-pointer items-start gap-2 text-[11px] text-slate-300">
                    <input type="checkbox" checked={checks[i]} onChange={() => setChecks(checks.map((x, j) => (j === i ? !x : x)))} className="mt-0.5 accent-teal-400" />{c}
                  </label>
                </li>
              ))}
            </ul>
            {!checks.every(Boolean) && <div className="mt-1.5 text-[10px] text-slate-500">Chưa đủ 5 dấu tích thì chưa vào lệnh.</div>}
          </div>
        </div>
      </div>

      {funds && <GoldFunds data={funds} />}

      <div className="mt-3 rounded-xl border border-teal-400/25 bg-teal-400/5 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-bold text-teal-200">🤖 Góc nhìn AI (Gemini)</div>
            {ai && stream == null && <div className="text-[10px] text-slate-500">{ai.model} · {dateTime(ai.at)} ({ago(ai.at)}) · giá lúc đó {p0(ai.price)}{ai.tokens ? ` · ${ai.tokens} tokens` : ''}</div>}
          </div>
          <button onClick={() => void analyze()} disabled={stream != null}
            className="rounded-lg bg-gradient-to-r from-teal-400 to-sky-500 px-3 py-1.5 text-xs font-bold text-slate-950 disabled:opacity-60">
            {stream != null ? 'Đang phân tích…' : !hasKey ? 'Nhập API key để dùng' : ai ? '⟳ Phân tích lại' : '⚡ Phân tích bằng AI'}
          </button>
        </div>
        {stale && stream == null && <div className="mt-2 rounded-lg bg-amber-400/10 px-2 py-1 text-[11px] text-amber-200">Phân tích đã cũ (giá đổi {signed(moved, 1)} từ lúc đó) — nên phân tích lại.</div>}
        {err && <div className="mt-2 text-[11px] text-rose-300">{err}</div>}
        {(stream ?? ai?.text) ? <Markdown text={stream ?? ai!.text} className="mt-2 text-[13px] leading-relaxed text-slate-200" />
          : <p className="mt-2 text-[11px] text-slate-400">AI đọc số liệu ở trên cùng bối cảnh DXY, lợi suất, Fed, quỹ lớn, tin sắp ra; nêu kịch bản chính, kịch bản ngược và tự phản biện.</p>}
      </div>

      <p className="mt-2 text-[10px] leading-relaxed text-slate-600">
        Kịch bản sinh từ quy tắc (EMA, ADX, ATR, đỉnh/đáy) trên dữ liệu hợp đồng vàng COMEX quy về giá giao ngay; giá sàn của bạn có thể lệch vài đô. Không phải khuyến nghị đầu tư — chưa có bằng chứng quy tắc này sinh lời.
      </p>
    </section>
  );
}
