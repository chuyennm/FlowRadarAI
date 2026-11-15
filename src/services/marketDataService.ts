/**
 * Market data pipeline (offline-first, layered):
 *   1. IndexedDB cached snapshot / bundled fallback  → instant first paint, works offline
 *   2. /data/snapshot.json built by GitHub Actions    → Yahoo + US Treasury + VNDirect (server-side, no CORS)
 *   3. Live browser overlays (CORS-friendly APIs)     → CoinGecko (BTC/ETH/USDT.D), Gold-API (XAU), VNDirect (VN-Index)
 *   4. Best-effort Yahoo via public CORS proxy        → only when the server snapshot is stale
 */
import instrumentsJson from '../data/instruments.json';
import fallback from '../data/fallbackSnapshot.json';
import type { Instrument, MarketState, Quote, Snapshot } from '../types';
import { getCachedSnapshot, saveSnapshot } from './indexedDbCache';

export const INSTRUMENTS = instrumentsJson as Instrument[];
export const BY_ID = Object.fromEntries(INSTRUMENTS.map((i) => [i.id, i])) as Record<string, Instrument>;
export const NAMES = Object.fromEntries(INSTRUMENTS.map((i) => [i.id, i.short]));
const BUNDLED = fallback as unknown as Snapshot;

async function fetchJson<T>(url: string, { timeout = 8000, retries = 2, text = false } = {}): Promise<T> {
  let err: unknown;
  for (let i = 0; i <= retries; i++) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeout);
    try {
      const r = await fetch(url, { signal: ctl.signal, cache: 'no-store' });
      if (r.status === 429) throw new Error('rate-limited');
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return (text ? await r.text() : await r.json()) as T;
    } catch (e) {
      err = e;
      if (i < retries) await new Promise((res) => setTimeout(res, 600 * 2 ** i + Math.random() * 300));
    } finally {
      clearTimeout(timer);
    }
  }
  throw err;
}

const freshest = (s: Snapshot) => Math.max(s.generatedAt, ...Object.values(s.quotes).map((q) => q.marketTime || 0));

/** Instant: last good snapshot from IndexedDB, else the one bundled at build time. */
export async function loadInitial(): Promise<MarketState> {
  const cached = await getCachedSnapshot();
  const snap = cached && cached.generatedAt >= BUNDLED.generatedAt ? cached : BUNDLED;
  return {
    snapshot: snap,
    origin: cached && snap === cached ? 'cache' : 'bundled',
    freshestAt: freshest(snap),
    liveSources: [],
    errors: [],
  };
}

function withLive(q: Quote | undefined, price: number, prevClose: number, source: string): Quote | undefined {
  if (!q || !Number.isFinite(price) || price <= 0) return q;
  const spark = q.spark.length ? [...q.spark.slice(0, -1), price] : [price];
  return {
    ...q,
    price,
    prevClose,
    change: price - prevClose,
    changePct: (price / prevClose - 1) * 100,
    spark,
    marketTime: Date.now(),
    source,
    live: true,
    stale: false,
    dayHigh: q.dayHigh ? Math.max(q.dayHigh, price) : q.dayHigh,
    dayLow: q.dayLow ? Math.min(q.dayLow, price) : q.dayLow,
  };
}

type CgSimple = Record<string, { usd: number; usd_24h_change: number }>;
interface CgGlobal { data: { market_cap_percentage: Record<string, number>; market_cap_change_percentage_24h_usd: number } }

async function overlayCrypto(quotes: Record<string, Quote>) {
  const ids = INSTRUMENTS.filter((i) => i.coingecko);
  const j = await fetchJson<CgSimple>(
    `https://api.coingecko.com/api/v3/simple/price?ids=${ids.map((i) => i.coingecko).join(',')}&vs_currencies=usd&include_24hr_change=true`,
    { retries: 1 },
  );
  for (const inst of ids) {
    const d = j[inst.coingecko!];
    if (!d) continue;
    const prev = d.usd / (1 + d.usd_24h_change / 100);
    quotes[inst.id] = withLive(quotes[inst.id], d.usd, prev, 'coingecko')!;
  }
  try {
    const g = await fetchJson<CgGlobal>('https://api.coingecko.com/api/v3/global', { retries: 0 });
    const dom = g.data.market_cap_percentage.usdt;
    const q = quotes.USDTD;
    if (q && dom) {
      const prev = q.prevClose && Date.now() - q.marketTime < 6 * 3600_000 ? q.prevClose : dom * (1 + g.data.market_cap_change_percentage_24h_usd / 100);
      quotes.USDTD = { ...withLive(q, dom, prev, 'coingecko')!, totalMcapChangePct: g.data.market_cap_change_percentage_24h_usd };
    }
  } catch { /* optional */ }
}

async function overlayGold(quotes: Record<string, Quote>) {
  const g = await fetchJson<{ price: number }>('https://api.gold-api.com/price/XAU', { retries: 1 });
  const q = quotes.XAU;
  if (q && g.price) {
    // keep the server's previous close unless a new trading day started
    quotes.XAU = withLive(q, g.price, q.prevClose, 'gold-api')!;
  }
}

async function overlayVnIndex(quotes: Record<string, Quote>) {
  const now = Math.floor(Date.now() / 1000);
  const j = await fetchJson<{ s: string; t: number[]; c: number[]; h: number[]; l: number[] }>(
    `https://dchart-api.vndirect.com.vn/dchart/history?resolution=D&symbol=VNINDEX&from=${now - 10 * 86400}&to=${now}`,
    { retries: 1 },
  );
  const q = quotes.VNI;
  if (j.s !== 'ok' || !q || j.c.length < 2) return;
  const price = j.c.at(-1)!;
  const prevClose = j.c.at(-2)!;
  const lastBarDay = j.t.at(-1)! * 1000;
  const isNewBar = lastBarDay > (q.marketTime ?? 0) - 12 * 3600_000;
  const spark = isNewBar && Math.abs((q.spark.at(-1) ?? 0) - price) > 1e-6 && lastBarDay > q.marketTime
    ? [...q.spark.slice(1), price]
    : [...q.spark.slice(0, -1), price];
  quotes.VNI = {
    ...q, price, prevClose, change: price - prevClose, changePct: (price / prevClose - 1) * 100, spark,
    dayHigh: j.h.at(-1), dayLow: j.l.at(-1), marketTime: lastBarDay + 8 * 3600_000, source: 'vndirect', live: true,
  };
}

const PROXIES = [
  (u: string) => `https://corsproxy.io/?url=${encodeURIComponent(u)}`,
  (u: string) => `https://api.codetabs.com/v1/proxy/?quest=${encodeURIComponent(u)}`,
];

interface SparkResp { spark: { result: { symbol: string; response: { meta: { regularMarketPrice: number; regularMarketTime: number } }[] }[] } }

/** Best effort: refresh Yahoo-only quotes through a public CORS proxy. Never blocks the UI. */
async function overlayYahooProxy(quotes: Record<string, Quote>) {
  const list = INSTRUMENTS.filter((i) => i.yahoo && !i.coingecko && !['XAU', 'VNI', 'US02Y'].includes(i.id));
  const url = `https://query1.finance.yahoo.com/v7/finance/spark?symbols=${list.map((i) => encodeURIComponent(i.yahoo!)).join(',')}&range=1d&interval=1d`;
  for (const p of PROXIES) {
    try {
      const j = await fetchJson<SparkResp>(p(url), { timeout: 6000, retries: 0 });
      let n = 0;
      for (const r of j.spark?.result ?? []) {
        const inst = list.find((i) => i.yahoo === r.symbol);
        const meta = r.response?.[0]?.meta;
        const q = inst && quotes[inst.id];
        if (!inst || !q || !meta?.regularMarketPrice) continue;
        const t = meta.regularMarketTime * 1000;
        if (t <= q.marketTime) continue;
        const price = meta.regularMarketPrice;
        const isYield = inst.kind === 'yield';
        quotes[inst.id] = {
          ...q, price, change: price - q.prevClose,
          changePct: isYield ? price - q.prevClose : (price / q.prevClose - 1) * 100,
          spark: [...q.spark.slice(0, -1), price], marketTime: t, source: 'yahoo-live', live: true,
        };
        n++;
      }
      if (n) return;
    } catch { /* try next proxy */ }
  }
  throw new Error('proxy unavailable');
}

export async function refreshMarket(prev: MarketState): Promise<MarketState> {
  const errors: string[] = [];
  let snapshot = prev.snapshot;
  let origin = prev.origin;
  try {
    const s = await fetchJson<Snapshot>(`${import.meta.env.BASE_URL}data/snapshot.json?t=${Math.floor(Date.now() / 60000)}`, {
      retries: 1,
    });
    if (s?.quotes && s.generatedAt >= (snapshot.generatedAt ?? 0) - 60_000) {
      snapshot = s;
      origin = 'server';
    }
  } catch {
    errors.push('Không tải được snapshot máy chủ – dùng dữ liệu đã lưu');
  }

  const quotes: Record<string, Quote> = structuredClone(snapshot.quotes);
  const live: string[] = [];
  const serverAgeMin = (Date.now() - snapshot.generatedAt) / 60000;
  const tasks: [string, Promise<void>][] = [
    ['CoinGecko', overlayCrypto(quotes)],
    ['Gold-API', overlayGold(quotes)],
    ['VNDirect', overlayVnIndex(quotes)],
  ];
  if (serverAgeMin > 20) tasks.push(['Yahoo', overlayYahooProxy(quotes)]);
  const res = await Promise.allSettled(tasks.map((t) => t[1]));
  res.forEach((r, i) => {
    if (r.status === 'fulfilled') live.push(tasks[i][0]);
    else if (tasks[i][0] !== 'Yahoo') errors.push(`${tasks[i][0]}: ${(r.reason as Error)?.message ?? 'lỗi'}`);
  });

  const merged: Snapshot = { ...snapshot, quotes };
  if (live.length || origin === 'server') {
    origin = live.length ? 'live' : origin;
    void saveSnapshot(merged);
  }
  return { snapshot: merged, origin, freshestAt: freshest(merged), liveSources: live, errors };
}
