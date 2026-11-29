#!/usr/bin/env node
/**
 * Builds public/data/snapshot.json server-side (GitHub Actions cron).
 * Yahoo Finance blocks browser CORS, so the heavy lifting is done here and the PWA
 * reads a same-origin static file. Crypto & gold are refreshed live in the browser.
 *
 * Usage: node scripts/fetch-snapshot.mjs [--prev https://.../data/snapshot.json]
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const instruments = JSON.parse(await readFile(resolve(root, 'src/data/instruments.json'), 'utf8'));
const OUT = resolve(root, 'public/data/snapshot.json');
const UA = 'Mozilla/5.0 (compatible; FlowRadarBot/1.0)';
const DAY = 86400_000;

const prevArgIdx = process.argv.indexOf('--prev');
const prevUrl = prevArgIdx > 0 ? process.argv[prevArgIdx + 1] : process.env.PREV_SNAPSHOT_URL;

async function getJson(url, tries = 3, asText = false) {
  let lastErr;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: '*/*' } });
      if (!r.ok) throw new Error(`HTTP ${r.status} ${url}`);
      return asText ? await r.text() : await r.json();
    } catch (e) {
      lastErr = e;
      await new Promise((res) => setTimeout(res, 800 * (i + 1)));
    }
  }
  throw lastErr;
}

/** Source keys that failed in this run → snapshot.health (alerts.mjs notifies when it persists) */
const failed = new Set();

const round = (v, d = 6) => (v == null || !Number.isFinite(v) ? null : Math.round(v * 10 ** d) / 10 ** d);

function pointAtOrBefore(ts, closes, target) {
  let best = null;
  for (let i = 0; i < ts.length; i++) {
    if (closes[i] == null) continue;
    if (ts[i] * 1000 <= target) best = closes[i];
  }
  return best;
}

function buildQuote(resp, inst) {
  const meta = resp.meta;
  const ts = resp.timestamp ?? [];
  const closesRaw = resp.indicators?.quote?.[0]?.close ?? [];
  const pairs = ts.map((t, i) => [t, closesRaw[i]]).filter(([, c]) => c != null);
  const t = pairs.map((p) => p[0]);
  const c = pairs.map((p) => p[1]);
  const price = meta.regularMarketPrice ?? c.at(-1);
  const marketTime = (meta.regularMarketTime ?? t.at(-1)) * 1000;
  // Previous close = last daily close strictly before the current session's day
  const sessionDay = Math.floor((marketTime + (meta.gmtoffset ?? 0) * 1000) / DAY);
  let prevClose = null;
  for (let i = c.length - 1; i >= 0; i--) {
    const d = Math.floor((t[i] * 1000 + (meta.gmtoffset ?? 0) * 1000) / DAY);
    if (d < sessionDay) { prevClose = c[i]; break; }
  }
  prevClose ??= meta.chartPreviousClose ?? c.at(-2) ?? price;
  const week = pointAtOrBefore(t, c, marketTime - 7 * DAY) ?? c[0];
  const month = c[0];
  const spark = c.slice(-22);
  if (spark.length && Math.abs(spark.at(-1) - price) / price > 1e-6) spark[spark.length - 1] = price;
  const isYield = inst.kind === 'yield';
  return {
    price: round(price),
    prevClose: round(prevClose),
    change: round(price - prevClose),
    changePct: round(isYield ? price - prevClose : (price / prevClose - 1) * 100, 4),
    change7d: round(isYield ? price - week : (price / week - 1) * 100, 4),
    change30d: round(isYield ? price - month : (price / month - 1) * 100, 4),
    high52: round(meta.fiftyTwoWeekHigh),
    low52: round(meta.fiftyTwoWeekLow),
    dayHigh: round(meta.regularMarketDayHigh),
    dayLow: round(meta.regularMarketDayLow),
    spark: spark.map((v) => round(v, 4)),
    marketTime,
    currency: meta.currency,
    source: 'yahoo',
  };
}

async function fetchYahoo() {
  const list = instruments.filter((i) => i.yahoo);
  const out = {};
  // spark endpoint caps symbols per call ≈ 20; chunk to be safe
  for (let k = 0; k < list.length; k += 10) {
    const chunk = list.slice(k, k + 10);
    const url = `https://query1.finance.yahoo.com/v7/finance/spark?symbols=${chunk
      .map((i) => encodeURIComponent(i.yahoo))
      .join(',')}&range=1mo&interval=1d`;
    try {
      const j = await getJson(url);
      for (const r of j.spark?.result ?? []) {
        const inst = chunk.find((i) => i.yahoo === r.symbol);
        const resp = r.response?.[0];
        if (inst && resp?.meta) out[inst.id] = buildQuote(resp, inst);
      }
    } catch (e) {
      console.warn('spark chunk failed', e.message);
    }
  }
  // Retry missing symbols individually via chart endpoint
  for (const inst of list.filter((i) => !out[i.id])) {
    try {
      const j = await getJson(
        `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(inst.yahoo)}?range=1mo&interval=1d`,
      );
      const resp = j.chart?.result?.[0];
      if (resp?.meta) out[inst.id] = buildQuote(resp, inst);
    } catch (e) {
      console.warn('chart failed', inst.id, e.message);
    }
  }
  return out;
}

async function main() {
  let prev = null;
  if (prevUrl) {
    try { prev = await getJson(prevUrl, 2); } catch { console.warn('no previous snapshot'); }
  } else {
    try { prev = JSON.parse(await readFile(OUT, 'utf8')); } catch { /* first run */ }
  }

  const quotes = await fetchYahoo();

  // Spot gold from gold-api (Yahoo only has futures): rebase futures move onto spot
  try {
    const g = await getJson('https://api.gold-api.com/price/XAU');
    const fut = quotes.XAU;
    if (g?.price && fut) {
      const ratio = g.price / fut.price;
      quotes.XAU = {
        ...fut,
        price: round(g.price),
        prevClose: round(fut.prevClose * ratio),
        change: round(g.price - fut.prevClose * ratio),
        dayHigh: round(fut.dayHigh * ratio),
        dayLow: round(fut.dayLow * ratio),
        high52: round(fut.high52 * ratio),
        low52: round(fut.low52 * ratio),
        spark: fut.spark.map((v) => round(v * ratio, 4)),
        source: 'gold-api+yahoo',
        basis: round(ratio, 6), // spot / futures → lets the app convert futures history to spot levels
      };
    }
  } catch (e) { failed.add('gold-api'); console.warn('gold-api failed', e.message); }

  // VN-Index: Yahoo history is sparse → VNDirect dchart (daily OHLC, CORS-friendly)
  try {
    const now = Math.floor(Date.now() / 1000);
    const j = await getJson(
      `https://dchart-api.vndirect.com.vn/dchart/history?resolution=D&symbol=VNINDEX&from=${now - 45 * 86400}&to=${now}`,
    );
    if (j?.s === 'ok' && j.c?.length > 3) {
      const resp = {
        meta: {
          regularMarketPrice: j.c.at(-1),
          regularMarketTime: j.t.at(-1) + 8 * 3600, // VNDirect stamps sessions at 00:00 UTC → close ≈ 15:00 ICT
          gmtoffset: 7 * 3600,
          currency: 'VND',
          regularMarketDayHigh: j.h.at(-1),
          regularMarketDayLow: j.l.at(-1),
          fiftyTwoWeekHigh: quotes.VNI?.high52,
          fiftyTwoWeekLow: quotes.VNI?.low52,
        },
        timestamp: j.t,
        indicators: { quote: [{ close: j.c }] },
      };
      quotes.VNI = { ...buildQuote(resp, { kind: 'index' }), source: 'vndirect' };
    }
  } catch (e) { failed.add('vndirect'); console.warn('vndirect failed', e.message); }

  // US Treasury official daily par yield curve → US02Y (+ curve shape today vs ~1 month ago)
  let curve = prev?.curve ?? null;
  try {
    const year = new Date().getUTCFullYear();
    const rows = [];
    for (const y of [year, year - 1]) {
      const csv = await getJson(
        `https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/${y}/all?type=daily_treasury_yield_curve&field_tdr_date_value=${y}&page&_format=csv`,
        2,
        true,
      );
      const lines = csv.trim().split(/\r?\n/);
      const header = lines[0].split(',').map((h) => h.replace(/"/g, ''));
      for (const ln of lines.slice(1)) {
        const cells = ln.split(',');
        const [mm, dd, yy] = cells[0].split('/').map(Number);
        rows.push({ t: Date.UTC(yy, mm - 1, dd, 21), v: Object.fromEntries(header.map((h, i) => [h, parseFloat(cells[i])])) });
      }
      if (rows.length > 30) break;
    }
    rows.sort((a, b) => a.t - b.t);
    const r2 = rows.filter((r) => Number.isFinite(r.v['2 Yr']));
    if (r2.length > 5) {
      const last = r2.at(-1);
      const prevRow = r2.at(-2);
      const weekRow = [...r2].reverse().find((r) => r.t <= last.t - 7 * DAY) ?? r2[0];
      const monthRow = [...r2].reverse().find((r) => r.t <= last.t - 30 * DAY) ?? r2[0];
      const y2 = last.v['2 Yr'];
      quotes.US02Y = {
        price: y2,
        prevClose: prevRow.v['2 Yr'],
        change: round(y2 - prevRow.v['2 Yr'], 4),
        changePct: round(y2 - prevRow.v['2 Yr'], 4),
        change7d: round(y2 - weekRow.v['2 Yr'], 4),
        change30d: round(y2 - monthRow.v['2 Yr'], 4),
        spark: r2.slice(-22).map((r) => r.v['2 Yr']),
        marketTime: last.t,
        currency: 'USD',
        source: 'us-treasury',
      };
      const tenors = ['3 Mo', '6 Mo', '1 Yr', '2 Yr', '5 Yr', '10 Yr', '30 Yr'];
      curve = {
        tenors: tenors.map((t) => t.replace(' Mo', 'T').replace(' Yr', 'N')),
        today: tenors.map((t) => last.v[t]),
        monthAgo: tenors.map((t) => monthRow.v[t]),
        date: last.t,
        monthAgoDate: monthRow.t,
      };
    }
  } catch (e) { failed.add('treasury'); console.warn('treasury failed', e.message); }

  // USDT dominance (CoinGecko global) + rolling history kept across runs
  try {
    const g = await getJson('https://api.coingecko.com/api/v3/global');
    const dom = g.data.market_cap_percentage.usdt;
    let totalChg = g.data.market_cap_change_percentage_24h_usd ?? 0;
    let usdtChg = 0;
    try {
      const m = await getJson('https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=tether');
      usdtChg = m?.[0]?.market_cap_change_percentage_24h ?? 0;
    } catch { /* optional */ }
    const now = Date.now();
    const hist = (prev?.history?.USDTD ?? []).filter((p) => p[0] > now - 35 * DAY);
    hist.push([now, round(dom, 4)]);
    // Keep at most ~1 point per 3h to stay small
    const thinned = hist.filter((p, i) => i === hist.length - 1 || hist[i + 1][0] - p[0] > 3 * 3600_000);
    const prev24 = pointAtOrBefore(thinned.map((p) => p[0] / 1000), thinned.map((p) => p[1]), now - DAY);
    // Without 24h history: dom_prev = dom · (1+Δtotal) / (1+Δusdt)
    const prevDom = prev24 ?? (dom * (1 + totalChg / 100)) / (1 + usdtChg / 100);
    const week = pointAtOrBefore(thinned.map((p) => p[0] / 1000), thinned.map((p) => p[1]), now - 7 * DAY);
    quotes.USDTD = {
      price: round(dom, 4),
      prevClose: round(prevDom, 4),
      change: round(dom - prevDom, 4),
      changePct: round((dom / prevDom - 1) * 100, 4),
      change7d: week ? round((dom / week - 1) * 100, 4) : null,
      spark: thinned.slice(-40).map((p) => p[1]),
      marketTime: now,
      source: 'coingecko',
      totalMcapChangePct: round(totalChg, 3),
    };
    prev = { ...prev, history: { ...(prev?.history ?? {}), USDTD: thinned } };
  } catch (e) { failed.add('coingecko'); console.warn('coingecko global failed', e.message); }

  // Economic calendar (ForexFactory weekly feed, no browser CORS) — fetched at most ~hourly
  // because the feed is rate limited. Events from previous runs are kept so that "next week"
  // (published late in the week) and the current week accumulate into one list.
  let calendar = prev?.calendar ?? { fetchedAt: 0, events: [] };
  if (Date.now() - (calendar.fetchedAt ?? 0) > 50 * 60_000) {
    const fresh = [];
    let okFetch = false;
    for (const w of ['thisweek', 'nextweek']) {
      try {
        const list = await getJson(`https://nfs.faireconomy.media/ff_calendar_${w}.json`, 1);
        if (Array.isArray(list)) { fresh.push(...list); okFetch = true; }
      } catch { /* nextweek is only published near the weekend */ }
    }
    if (!okFetch) failed.add('calendar');
    if (okFetch) {
      const key = (e) => `${e.country}|${e.title}|${e.date}`;
      const map = new Map((calendar.events ?? []).map((e) => [key(e), e]));
      for (const e of fresh) {
        if (!['High', 'Medium', 'Holiday'].includes(e.impact)) continue;
        map.set(key(e), { t: Date.parse(e.date), title: e.title, country: e.country, impact: e.impact, forecast: e.forecast || '', previous: e.previous || '', date: e.date });
      }
      const cut = Date.now() - 9 * DAY;
      calendar = {
        fetchedAt: Date.now(),
        events: [...map.values()].filter((e) => e.t >= cut).sort((a, b) => a.t - b.t),
      };
    }
  }


  // ── Vietnam: Vietcombank USD/VND, SJC gold (PNJ board), foreign net flows on HOSE ──────
  const vn = { ...(prev?.vn ?? {}) };
  try {
    const xml = await getJson('https://portal.vietcombank.com.vn/Usercontrols/TVPortal.TyGia/pXML.aspx', 2, true);
    const m = xml.match(/CurrencyCode="USD"[^>]*Buy="([\d,.]+)"[^>]*Transfer="([\d,.]+)"[^>]*Sell="([\d,.]+)"/);
    const num = (x) => parseFloat(x.replace(/,/g, ''));
    if (!m) throw new Error('USD row not found');
    vn.vcb = { buy: num(m[1]), transfer: num(m[2]), sell: num(m[3]), at: Date.now() };
  } catch (e) { failed.add('vcb'); console.warn('vietcombank failed', e.message); }
  try {
    const j = await getJson('https://query1.finance.yahoo.com/v8/finance/chart/VND%3DX?range=3mo&interval=1d');
    const r = j.chart?.result?.[0];
    if (r?.meta) vn.usdvnd = buildQuote(r, { kind: 'fx' });
  } catch (e) { failed.add('yahoo:USDVND'); console.warn('usdvnd failed', e.message); }
  try {
    const j = await getJson('https://edge-api.pnj.io/ecom-frontend/v1/get-gold-price?zone=00');
    const pick = (code) => j.data?.find((d) => d.masp === code);
    // PNJ quotes thousand VND per chỉ → ×10 000 = VND per lượng
    const toLuong = (d) => (d ? { buy: d.giamua * 10_000, sell: d.giaban * 10_000 } : null);
    const sjc = toLuong(pick('SJC'));
    if (!sjc || sjc.sell < 3e7 || sjc.sell > 1e9) throw new Error('SJC price out of range');
    const [dd, mm, yy, hh = 0, mi = 0] = (j.updateDate ?? '').split(/[/: ]/).map(Number);
    vn.gold = {
      sjc, ring: toLuong(pick('N24K')),
      at: yy ? Date.UTC(yy, mm - 1, dd, hh - 7, mi) : Date.now(),
      source: 'PNJ (TP.HCM)',
    };
  } catch (e) { failed.add('pnj'); console.warn('pnj gold failed', e.message); }
  // Premium of SJC over world gold converted at Vietcombank's selling rate (1 lượng = 1.20565 oz)
  if (vn.gold?.sjc && quotes.XAU?.price && vn.vcb?.sell) {
    const world = quotes.XAU.price * vn.vcb.sell * 1.20565;
    vn.premium = { world: Math.round(world), abs: Math.round(vn.gold.sjc.sell - world), pct: round((vn.gold.sjc.sell / world - 1) * 100, 2) };
    const now = Date.now();
    const hist = (prev?.history?.SJCPREM ?? []).filter((p) => p[0] > now - 120 * DAY);
    hist.push([now, vn.premium.pct]);
    const thinned = hist.filter((p, i) => i === hist.length - 1 || hist[i + 1][0] - p[0] > 6 * 3600_000);
    prev = { ...prev, history: { ...(prev?.history ?? {}), SJCPREM: thinned } };
  }
  try {
    const j = await getJson('https://api-finfo.vndirect.com.vn/v4/foreigns?q=code:VNINDEX&sort=tradingDate&size=30', 2);
    const rows = (j.data ?? []).map((d) => ({ d: d.tradingDate, net: Math.round(d.netVal), buy: Math.round(d.buyVal), sell: Math.round(d.sellVal) }));
    if (!rows.length) throw new Error('empty');
    vn.foreign = { rows: rows.reverse(), at: Date.now() };
  } catch (e) { failed.add('foreign'); console.warn('foreign flows failed', e.message); }

  // Keep stale values for anything that failed this round so the app never shows holes
  for (const inst of instruments) {
    if (!quotes[inst.id] && prev?.quotes?.[inst.id]) quotes[inst.id] = { ...prev.quotes[inst.id], stale: true };
    if (!quotes[inst.id] || quotes[inst.id].stale) failed.add(`quote:${inst.id}`);
  }

  // failing source → first time it was seen failing (carried across runs)
  const prevFailing = prev?.health?.failing ?? {};
  const health = {
    at: Date.now(),
    fresh: Object.values(quotes).filter((q) => !q.stale).length,
    total: instruments.length,
    failing: Object.fromEntries([...failed].map((k) => [k, prevFailing[k] ?? Date.now()])),
  };

  const ok = Object.values(quotes).filter((q) => !q.stale).length;
  if (ok < 8) {
    console.error(`Only ${ok} fresh quotes – refusing to overwrite snapshot`);
    if (prev?.quotes) {
      await mkdir(dirname(OUT), { recursive: true });
      await writeFile(OUT, JSON.stringify({ ...prev, health: { ...health, keptPrevious: true } }));
    }
    process.exit(prev?.quotes ? 0 : 1);
  }

  const snapshot = {
    v: 1,
    generatedAt: Date.now(),
    quotes,
    curve,
    calendar,
    vn,
    health,
    alerts: prev?.alerts ?? null,
    history: prev?.history ?? {},
  };
  await mkdir(dirname(OUT), { recursive: true });
  await writeFile(OUT, JSON.stringify(snapshot));
  console.log(`snapshot written: ${ok} fresh / ${Object.keys(quotes).length} total`);
}

main().catch((e) => { console.error(e); process.exit(1); });
