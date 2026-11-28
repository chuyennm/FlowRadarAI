/**
 * Cross-market chart: several assets on ONE chart so their push & pull is visible.
 * Built on TradingView Lightweight Charts (Apache-2.0). Loaded lazily — not in the main bundle.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  createChart, createSeriesMarkers, LineSeries, LineStyle,
  type IChartApi, type ISeriesApi, type SeriesMarker, type Time, type UTCTimestamp,
} from 'lightweight-charts';
import type { Snapshot } from '../types';
import { loadStatic, type ChartData, type FedData } from '../services/staticData';
import { corrLast, corrMatrix, returns, type Pt } from '../engine/correlation';
import { INSTRUMENTS } from '../services/marketDataService';
import { num, signed } from '../utils/format';

type Tf = '1d' | '1h';
type Mode = 'pct' | 'z' | 'raw';

const LABEL: Record<string, string> = {
  ...Object.fromEntries(INSTRUMENTS.map((i) => [i.id, i.short])),
  USDVND: 'USD/VND', XAU: 'Vàng', BRENT: 'Dầu Brent', USDTD: 'USDT.D',
};
const COLOR: Record<string, string> = {
  XAU: '#FBBF24', DXY: '#60A5FA', US10Y: '#F472B6', US02Y: '#E879F9', BRENT: '#FB923C', BTC: '#F59E0B',
  ETH: '#A78BFA', SPX: '#34D399', NDX: '#2DD4BF', VNI: '#F87171', USDVND: '#FDA4AF', USDJPY: '#93C5FD',
  VIX: '#CBD5E1', N225: '#C084FC', HSI: '#FCA5A5', DAX: '#86EFAC', FTSE: '#67E8F9', CAC: '#A5B4FC',
  BVSP: '#BEF264', USDTD: '#94A3B8',
};
const YIELD = new Set(['US10Y', 'US02Y']);
const ALL = ['XAU', 'DXY', 'US10Y', 'US02Y', 'BRENT', 'SPX', 'NDX', 'BTC', 'ETH', 'VNI', 'USDVND', 'USDJPY', 'VIX', 'N225', 'HSI', 'DAX', 'FTSE', 'CAC', 'BVSP', 'USDTD'];
const MATRIX = ['DXY', 'US10Y', 'XAU', 'BRENT', 'SPX', 'NDX', 'BTC', 'VNI', 'USDJPY', 'VIX'];

interface Preset { id: string; name: string; ids: string[]; inv: string[]; pair: [string, string]; read: string }
const PRESETS: Preset[] = [
  { id: 'gold', name: '🥇 Vàng · DXY · Lợi suất', ids: ['XAU', 'DXY', 'US10Y'], inv: ['DXY', 'US10Y'], pair: ['XAU', 'DXY'],
    read: 'DXY và US10Y đã được lật ngược: nếu 3 đường đi cùng nhau, vàng đang chạy theo "giá" của USD và lãi suất (quan hệ kinh điển). Vàng tăng mạnh hơn hẳn 2 đường kia = có lực mua riêng (NHTW gom, trú ẩn địa chính trị).' },
  { id: 'crypto', name: '₿ BTC · Nasdaq · ETH', ids: ['BTC', 'NDX', 'ETH'], inv: [], pair: ['BTC', 'NDX'],
    read: 'BTC thường đi như một cổ phiếu công nghệ đòn bẩy cao. Khi BTC tách khỏi Nasdaq (tương quan giảm mạnh) là lúc crypto có câu chuyện riêng — hoặc dấu hiệu sớm của đảo chiều.' },
  { id: 'oil', name: '🛢️ Dầu · Lợi suất · S&P', ids: ['BRENT', 'US10Y', 'SPX'], inv: [], pair: ['BRENT', 'US10Y'],
    read: 'Dầu tăng kéo lợi suất tăng (lo lạm phát) mà S&P đi xuống = áp lực lạm phát đình trệ. Dầu và S&P cùng tăng = nhu cầu kinh tế tốt, không đáng lo.' },
  { id: 'carry', name: '🇯🇵 Carry trade Yên Nhật', ids: ['USDJPY', 'N225', 'NDX'], inv: [], pair: ['USDJPY', 'N225'],
    read: 'USD/JPY giảm nhanh (Yên mạnh lên) trong khi Nikkei & Nasdaq rơi = nhà đầu tư đang đóng vị thế vay Yên để mua tài sản rủi ro — có thể lan rộng toàn cầu (như 8/2024).' },
  { id: 'vn', name: '🇻🇳 VN-Index · USD', ids: ['VNI', 'DXY', 'USDVND'], inv: ['DXY', 'USDVND'], pair: ['VNI', 'DXY'],
    read: 'DXY và USD/VND đã được lật ngược: USD mạnh lên (đường đi xuống) thường đi kèm khối ngoại bán ròng và VN-Index yếu. VN-Index tăng dù USD mạnh = dòng tiền nội đang dẫn dắt.' },
  { id: 'fear', name: '😱 Nỗi sợ · VIX', ids: ['VIX', 'SPX', 'BTC'], inv: ['VIX'], pair: ['VIX', 'SPX'],
    read: 'VIX đã được lật ngược. S&P tăng nhưng VIX (lật) lại đi xuống = người lớn đang mua bảo hiểm dù giá tăng — tín hiệu thận trọng.' },
];

const RANGES: Record<Tf, { id: string; label: string; days: number }[]> = {
  '1d': [{ id: '1m', label: '1T', days: 31 }, { id: '3m', label: '3T', days: 92 }, { id: '6m', label: '6T', days: 183 }, { id: '1y', label: '1N', days: 366 }, { id: '2y', label: '2N', days: 740 }],
  '1h': [{ id: '1w', label: '1 tuần', days: 7 }, { id: '2w', label: '2 tuần', days: 14 }, { id: '1m', label: '1T', days: 31 }, { id: '3m', label: '3T', days: 92 }],
};
const VN_SHIFT = 7 * 3600; // show hourly bars in Vietnam time

const LS = 'fr_chart';
function loadPrefs() {
  try { return JSON.parse(localStorage.getItem(LS) ?? 'null') as { ids: string[]; inv: string[]; tf: Tf; range: string; mode: Mode; preset: string | null } | null; } catch { return null; }
}

const toTime = (t: string | number, tf: Tf): Time => (tf === '1d' ? (t as string) : ((t as number) + VN_SHIFT) as UTCTimestamp);
const tKey = (t: Time) => (typeof t === 'object' ? `${t.year}-${String(t.month).padStart(2, '0')}-${String(t.day).padStart(2, '0')}` : t);

/** Append/replace the last point with the live snapshot price */
function withLive(id: string, s: Pt[], tf: Tf, snap: Snapshot): Pt[] {
  const q = snap.quotes[id] ?? (id === 'USDVND' ? snap.vn?.usdvnd : undefined);
  if (!q?.price || !s.length || q.stale) return s;
  const out = s.slice();
  if (tf === '1d') {
    const d = new Date(q.marketTime || snap.generatedAt).toISOString().slice(0, 10);
    if (d > (out.at(-1)![0] as string)) out.push([d, q.price]); else if (d === out.at(-1)![0]) out[out.length - 1] = [d, q.price];
  } else {
    const t = Math.floor((q.marketTime || snap.generatedAt) / 3600_000) * 3600;
    if (t > (out.at(-1)![0] as number)) out.push([t, q.price]);
  }
  return out;
}

function seriesFor(id: string, tf: Tf, data: ChartData | null, snap: Snapshot): Pt[] {
  if (id === 'USDTD') {
    const h = snap.history?.USDTD ?? [];
    if (tf === '1h') return h.map(([t, v]) => [Math.floor(t / 1000), v] as Pt);
    return [...new Map(h.map(([t, v]) => [new Date(t).toISOString().slice(0, 10), v])).entries()];
  }
  const s = data?.series[id];
  return s ? withLive(id, s, tf, snap) : [];
}

function transform(id: string, s: Pt[], mode: Mode, inv: boolean): Pt[] {
  if (!s.length) return s;
  const sign = inv ? -1 : 1;
  if (mode === 'raw') return s;
  if (mode === 'pct') {
    const b = s[0][1];
    return s.map(([t, v]) => [t, sign * (YIELD.has(id) ? (v - b) * 100 : (v / b - 1) * 100)]);
  }
  const vals = s.map((p) => p[1]);
  const m = vals.reduce((a, x) => a + x, 0) / vals.length;
  const sd = Math.sqrt(vals.reduce((a, x) => a + (x - m) ** 2, 0) / vals.length) || 1;
  return s.map(([t, v]) => [t, sign * ((v - m) / sd)]);
}

export default function ChartLab({ snapshot, fed }: { snapshot: Snapshot; fed: FedData | null }) {
  const saved = useMemo(loadPrefs, []);
  const [tf, setTf] = useState<Tf>(saved?.tf ?? '1d');
  const [range, setRange] = useState(saved?.range ?? '6m');
  const [mode, setMode] = useState<Mode>(saved?.mode ?? 'pct');
  const [ids, setIds] = useState<string[]>(saved?.ids ?? PRESETS[0].ids);
  const [inv, setInv] = useState<string[]>(saved?.inv ?? PRESETS[0].inv);
  const [preset, setPreset] = useState<string | null>(saved ? saved.preset : PRESETS[0].id);
  const [data, setData] = useState<Partial<Record<Tf, ChartData>>>({});
  const [legend, setLegend] = useState<{ time: string; rows: { id: string; v: number; raw: number }[] } | null>(null);
  const [picker, setPicker] = useState(false);

  const box = useRef<HTMLDivElement>(null);
  const chart = useRef<IChartApi | null>(null);
  const lines = useRef<Map<string, ISeriesApi<'Line'>>>(new Map());
  const rawAt = useRef<Map<string, Map<string | number, number>>>(new Map());

  useEffect(() => {
    try { localStorage.setItem(LS, JSON.stringify({ ids, inv, tf, range, mode, preset })); } catch { /* ignore */ }
  }, [ids, inv, tf, range, mode, preset]);

  // hourly data is only fetched when first needed
  useEffect(() => {
    if (data[tf]) return;
    let alive = true;
    void loadStatic(tf === '1d' ? 'chart-1d' : 'chart-1h').then((d) => { if (alive && d) setData((x) => ({ ...x, [tf]: d })); });
    return () => { alive = false; };
  }, [tf, data]);

  // create the chart once
  useEffect(() => {
    if (!box.current) return;
    const c = createChart(box.current, {
      autoSize: true,
      layout: { background: { color: 'transparent' }, textColor: '#94a3b8', fontFamily: 'inherit', attributionLogo: true },
      grid: { vertLines: { color: 'rgba(51,65,85,.25)' }, horzLines: { color: 'rgba(51,65,85,.25)' } },
      rightPriceScale: { borderColor: '#1e293b' },
      leftPriceScale: { borderColor: '#1e293b' },
      timeScale: { borderColor: '#1e293b', rightOffset: 3 },
      crosshair: { horzLine: { color: '#475569' }, vertLine: { color: '#475569' } },
      localization: { locale: 'vi-VN' },
    });
    chart.current = c;
    c.subscribeCrosshairMove((p) => {
      if (!p.time || !p.seriesData.size) { setLegend(null); return; }
      const rows: { id: string; v: number; raw: number }[] = [];
      for (const [id, s] of lines.current) {
        const d = p.seriesData.get(s) as { value?: number } | undefined;
        if (d?.value == null) continue;
        rows.push({ id, v: d.value, raw: rawAt.current.get(id)?.get(tKey(p.time)) ?? NaN });
      }
      const t = p.time;
      const label = typeof t === 'number'
        ? new Date((t - VN_SHIFT) * 1000).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })
        : String(tKey(t)).split('-').reverse().join('/');
      setLegend({ time: label, rows });
    });
    return () => { c.remove(); chart.current = null; lines.current.clear(); };
  }, []);

  // (re)draw series
  const d = data[tf] ?? null;
  useEffect(() => {
    const c = chart.current;
    if (!c || !d) return;
    for (const s of lines.current.values()) c.removeSeries(s);
    lines.current.clear();
    rawAt.current.clear();

    const days = RANGES[tf].find((r) => r.id === range)?.days ?? 183;
    const cutMs = Date.now() - days * 86400_000;
    const inWin = (t: string | number) => (tf === '1d' ? Date.parse(t as string) >= cutMs : (t as number) * 1000 >= cutMs);
    const anyYield = mode === 'pct' && ids.some((i) => YIELD.has(i));
    c.applyOptions({
      leftPriceScale: { visible: anyYield },
      rightPriceScale: { visible: mode !== 'raw' },
      timeScale: { timeVisible: tf === '1h', secondsVisible: false },
    });

    let first: ISeriesApi<'Line'> | null = null;
    let firstPts: Pt[] = [];
    for (const id of ids) {
      const raw = seriesFor(id, tf, d, snapshot).filter(([t]) => inWin(t));
      if (raw.length < 2) continue;
      rawAt.current.set(id, new Map(raw.map(([t, v]) => [tf === '1d' ? t : (t as number) + VN_SHIFT, v])));
      const pts = transform(id, raw, mode, inv.includes(id));
      const unit = mode === 'pct' ? (YIELD.has(id) ? ' bp' : '%') : '';
      const s = c.addSeries(LineSeries, {
        color: COLOR[id] ?? '#e2e8f0',
        lineWidth: 2,
        lineStyle: inv.includes(id) ? LineStyle.Dashed : LineStyle.Solid,
        priceScaleId: mode === 'raw' ? id : anyYield && YIELD.has(id) ? 'left' : 'right',
        priceLineVisible: false,
        lastValueVisible: true,
        title: `${LABEL[id] ?? id}${inv.includes(id) ? ' ⇅' : ''}`,
        priceFormat: { type: 'custom', minMove: 0.01, formatter: (v: number) => (mode === 'raw' ? num(v, v > 1000 ? 0 : 2) : `${v > 0 ? '+' : ''}${v.toFixed(mode === 'z' ? 2 : YIELD.has(id) ? 0 : 1)}${unit}`) },
      });
      s.setData(pts.map(([t, v]) => ({ time: toTime(t, tf), value: v })));
      lines.current.set(id, s);
      if (!first) { first = s; firstPts = raw; }
    }

    // markers: Fed decisions (daily) · USD red news (hourly), snapped to the first series' points
    if (first && firstPts.length) {
      const snapTo = (ms: number): Time | null => {
        const p = firstPts.find(([t]) => (tf === '1d' ? Date.parse(t as string) + 86400_000 > ms : (t as number) * 1000 >= ms));
        return p ? toTime(p[0], tf) : null;
      };
      const marks: SeriesMarker<Time>[] = [];
      if (tf === '1d') {
        for (const [dd, bp] of fed?.moves ?? []) {
          const t = Date.parse(dd);
          if (t < cutMs) continue;
          const time = snapTo(t);
          if (time) marks.push({ time, position: bp > 0 ? 'aboveBar' : 'belowBar', shape: bp > 0 ? 'arrowUp' : 'arrowDown', color: bp > 0 ? '#FBBF24' : '#38BDF8', text: `Fed ${bp > 0 ? '+' : ''}${bp}` });
        }
      } else {
        for (const e of snapshot.calendar?.events ?? []) {
          if (e.country !== 'USD' || e.impact !== 'High' || e.t < cutMs || e.t > Date.now()) continue;
          const time = snapTo(e.t);
          if (time) marks.push({ time, position: 'aboveBar', shape: 'circle', color: '#F43F5E', text: e.title.replace(/ m\/m| y\/y|Federal Funds Rate/g, (x) => (x.startsWith('Fed') ? 'FOMC' : '')).slice(0, 14) });
        }
      }
      marks.sort((a, b) => (String(tKey(a.time)) < String(tKey(b.time)) ? -1 : 1));
      createSeriesMarkers(first, marks);
    }
    c.timeScale().fitContent();
  }, [d, ids, inv, mode, range, tf, snapshot, fed]);

  // correlations
  const matrix = useMemo(() => (data['1d'] ? corrMatrix(Object.fromEntries(MATRIX.map((id) => [id, seriesFor(id, '1d', data['1d']!, snapshot)])), MATRIX) : null), [data, snapshot]);
  const pre = PRESETS.find((p) => p.id === preset) ?? null;
  const pairCorr = useMemo(() => {
    if (!pre || !data['1d']) return null;
    const [a, b] = pre.pair;
    const ra = returns(a, seriesFor(a, '1d', data['1d']!, snapshot)), rb = returns(b, seriesFor(b, '1d', data['1d']!, snapshot));
    return { a, b, s: corrLast(ra, rb, 30), l: corrLast(ra, rb, 180) };
  }, [pre, data, snapshot]);

  const applyPreset = (p: Preset) => { setPreset(p.id); setIds(p.ids); setInv(p.inv); };
  const toggle = (id: string) => {
    setPreset(null);
    setIds((x) => (x.includes(id) ? x.filter((i) => i !== id) : x.length >= 6 ? x : [...x, id]));
  };
  const chip = (on: boolean) => `rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${on ? 'border-teal-400/50 bg-teal-400/10 text-teal-200' : 'border-slate-700 text-slate-400 hover:text-slate-200'}`;

  return (
    <section id="chart" className="glass scroll-mt-20 rounded-2xl p-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-slate-100">📈 Biểu đồ liên thị trường</h2>
          <p className="text-[11px] text-slate-500">Nhiều tài sản trên cùng một thang đo để thấy chúng kéo – đẩy nhau. Đường nét đứt ⇅ = đã lật ngược.</p>
        </div>
        <div className="flex flex-wrap gap-1">
          {(['1d', '1h'] as Tf[]).map((x) => (
            <button key={x} className={chip(tf === x)} onClick={() => { setTf(x); setRange(x === '1d' ? '6m' : '1m'); }}>{x === '1d' ? 'Ngày' : 'Giờ'}</button>
          ))}
          <span className="mx-1 w-px bg-slate-700" />
          {RANGES[tf].map((r) => <button key={r.id} className={chip(range === r.id)} onClick={() => setRange(r.id)}>{r.label}</button>)}
        </div>
      </div>

      <div className="mt-3 -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
        {PRESETS.map((p) => (
          <button key={p.id} onClick={() => applyPreset(p)}
            className={`shrink-0 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold ${preset === p.id ? 'border-amber-400/50 bg-amber-400/10 text-amber-200' : 'border-slate-800 bg-slate-900/50 text-slate-300'}`}>
            {p.name}
          </button>
        ))}
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {ids.map((id) => (
          <span key={id} className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900/60 py-0.5 pr-1 pl-2 text-[11px] text-slate-200">
            <span className="h-2 w-2 rounded-full" style={{ background: COLOR[id] }} />{LABEL[id] ?? id}
            <button onClick={() => { setPreset(null); setInv((x) => (x.includes(id) ? x.filter((i) => i !== id) : [...x, id])); }}
              className={`rounded px-1 ${inv.includes(id) ? 'bg-slate-700 text-amber-200' : 'text-slate-500'}`} title="Lật ngược đường này">⇅</button>
            <button onClick={() => toggle(id)} className="rounded px-1 text-slate-500 hover:text-rose-300" aria-label={`Bỏ ${LABEL[id]}`}>✕</button>
          </span>
        ))}
        {ids.length < 6 && <button onClick={() => setPicker(!picker)} className="rounded-lg border border-dashed border-slate-600 px-2 py-0.5 text-[11px] text-slate-400">＋ Thêm</button>}
        <div className="ml-auto flex gap-1">
          {([['pct', '% thay đổi'], ['z', 'Chuẩn hóa'], ['raw', 'Giá thực']] as [Mode, string][]).map(([m, l]) => (
            <button key={m} className={chip(mode === m)} onClick={() => setMode(m)}>{l}</button>
          ))}
        </div>
      </div>
      {picker && (
        <div className="mt-2 flex flex-wrap gap-1 rounded-xl border border-slate-800 bg-slate-950/60 p-2 fade-in">
          {ALL.filter((i) => !ids.includes(i)).map((id) => (
            <button key={id} onClick={() => { toggle(id); if (ids.length >= 5) setPicker(false); }} className="rounded-lg border border-slate-800 px-2 py-1 text-[11px] text-slate-300 hover:border-slate-600">
              <span className="mr-1 inline-block h-2 w-2 rounded-full" style={{ background: COLOR[id] }} />{LABEL[id] ?? id}
            </button>
          ))}
        </div>
      )}

      <div className="relative mt-2">
        <div ref={box} className="h-[300px] w-full sm:h-[380px]" />
        {!d && <div className="skeleton absolute inset-0 rounded-xl" />}
        <div className="pointer-events-none absolute top-1 left-1 z-10 rounded-lg bg-slate-950/70 px-2 py-1 text-[10px] leading-tight backdrop-blur">
          {legend ? (
            <>
              <div className="text-slate-400">{legend.time}</div>
              {legend.rows.map((r) => (
                <div key={r.id} className="num" style={{ color: COLOR[r.id] }}>
                  {LABEL[r.id] ?? r.id} {mode === 'raw' ? num(r.v, r.v > 1000 ? 0 : 2) : `${r.v > 0 ? '+' : ''}${r.v.toFixed(mode === 'z' ? 2 : 1)}${mode === 'pct' ? (YIELD.has(r.id) ? 'bp' : '%') : 'σ'}`}
                  {mode !== 'raw' && Number.isFinite(r.raw) && <span className="text-slate-500"> · {num(r.raw, r.raw > 1000 ? 0 : 2)}</span>}
                </div>
              ))}
            </>
          ) : (
            <div className="text-slate-500">{mode === 'pct' ? 'Thay đổi % từ đầu khung (lợi suất: bp, trục trái)' : mode === 'z' ? 'Chuẩn hóa: số độ lệch chuẩn so với trung bình khung' : 'Giá thực, mỗi đường một thang riêng'}</div>
          )}
        </div>
      </div>

      {pre && (
        <div className="mt-3 rounded-xl border border-amber-400/20 bg-amber-400/5 p-3 text-[12px] leading-relaxed text-slate-300">
          <b className="text-amber-200">Cách đọc:</b> {pre.read}
          {pairCorr?.s != null && (
            <div className="num mt-1.5 text-[11px] text-slate-400">
              Tương quan {LABEL[pairCorr.a]} – {LABEL[pairCorr.b]}: 30 phiên <b className={corrTone(pairCorr.s)}>{signed(pairCorr.s, 2, '')}</b> · 6 tháng <b className={corrTone(pairCorr.l)}>{signed(pairCorr.l, 2, '')}</b>
              {pairCorr.l != null && Math.abs(pairCorr.s - pairCorr.l) >= 0.5 && <span className="ml-1 text-amber-300">⚠ quan hệ đang thay đổi</span>}
            </div>
          )}
        </div>
      )}

      {matrix && <CorrMatrix m={matrix} />}
      <p className="mt-2 text-[10px] text-slate-600">
        Biểu đồ: TradingView Lightweight Charts™ · Dữ liệu: Yahoo Finance, VNDirect, US Treasury, CoinGecko. Khung giờ hiển thị theo giờ Việt Nam; mốc ▲▼ = Fed đổi lãi suất, ● = tin đỏ USD.
      </p>
    </section>
  );
}

const corrTone = (v: number | null) => (v == null ? 'text-slate-500' : v >= 0.3 ? 'text-emerald-400' : v <= -0.3 ? 'text-rose-400' : 'text-slate-300');

function CorrMatrix({ m }: { m: ReturnType<typeof corrMatrix> }) {
  const bg = (v: number | null) => {
    if (v == null) return 'transparent';
    const a = Math.min(1, Math.abs(v)) * 0.75;
    return v >= 0 ? `rgba(52,211,153,${a})` : `rgba(251,113,133,${a})`;
  };
  const broke = m.flat().filter((c) => c.broke && c.a < c.b);
  return (
    <div className="mt-4">
      <div className="mb-1.5 text-xs font-bold text-slate-200">Ma trận tương quan 30 phiên <span className="font-normal text-slate-500">(lợi nhuận ngày · xanh = cùng chiều, đỏ = ngược chiều · ! = khác hẳn 6 tháng)</span></div>
      <div className="overflow-x-auto">
        <table className="num mx-auto text-[10px]">
          <thead>
            <tr><th />{m[0].map((c) => <th key={c.b} className="px-0.5 pb-1 font-medium text-slate-400 [writing-mode:vertical-rl] sm:[writing-mode:horizontal-tb]">{LABEL[c.b] ?? c.b}</th>)}</tr>
          </thead>
          <tbody>
            {m.map((row) => (
              <tr key={row[0].a}>
                <th className="pr-1.5 text-right font-medium whitespace-nowrap text-slate-400">{LABEL[row[0].a] ?? row[0].a}</th>
                {row.map((c) => (
                  <td key={c.b} className="h-7 w-9 text-center text-slate-50 sm:w-12" style={{ background: c.a === c.b ? 'rgba(51,65,85,.4)' : bg(c.short) }}
                    title={`${LABEL[c.a]} – ${LABEL[c.b]}: 30 phiên ${c.short?.toFixed(2) ?? '—'} · 6 tháng ${c.long?.toFixed(2) ?? '—'}`}>
                    {c.a === c.b ? '' : c.short == null ? '—' : c.short.toFixed(1).replace('0.', '.').replace('-.', '−.')}{c.broke ? '!' : ''}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {broke.length > 0 && (
        <ul className="mt-2 space-y-0.5 text-[11px] text-amber-200/90">
          {broke.slice(0, 4).map((c) => (
            <li key={c.a + c.b}>⚠ {LABEL[c.a]} – {LABEL[c.b]}: 30 phiên {signed(c.short, 2, '')} so với 6 tháng {signed(c.long, 2, '')} — quan hệ đang đổi, đáng theo dõi.</li>
          ))}
        </ul>
      )}
    </div>
  );
}
