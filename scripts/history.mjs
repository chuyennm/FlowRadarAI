#!/usr/bin/env node
/**
 * Regime history for the "Track record" panel → public/data/history.json
 *
 * One row per US trading day: [date, regime, confidence, prices[], source]
 *  - source 'b' = back-filled: the SAME engine re-run on daily closes (close-to-close moves)
 *  - source 'l' = live: last scan of that New York day (overwrites the row all day long)
 * Forward returns per regime are computed in the app, so nothing here is look-ahead.
 *
 *   node scripts/history.mjs              → update (back-fills automatically when empty)
 *   node scripts/history.mjs --backfill   → rebuild the back-filled part, keep live rows
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { localDay } from './local-day.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { evaluateRegime } = await import(pathToFileURL(resolve(root, 'src/engine/regimeEngine.ts')).href);
const instruments = JSON.parse(await readFile(resolve(root, 'src/data/instruments.json'), 'utf8'));
const NAMES = Object.fromEntries(instruments.map((i) => [i.id, i.short]));
const OUT = resolve(root, 'public/data/history.json');
const SNAP = resolve(root, 'public/data/snapshot.json');
const UA = 'Mozilla/5.0 (compatible; FlowRadarBot/1.0)';
const DAY = 86400_000;
/** Assets whose forward returns are tracked */
export const ASSETS = ['SPX', 'NDX', 'VNI', 'XAU', 'BTC', 'DXY', 'BRENT', 'US10Y'];

async function get(url, text = false, tries = 3) {
  let err;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: '*/*' } });
      if (!r.ok) throw new Error(`HTTP ${r.status} ${url}`);
      return text ? await r.text() : await r.json();
    } catch (e) { err = e; await new Promise((s) => setTimeout(s, 800 * (i + 1))); }
  }
  throw err;
}

const nyDate = (t) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(t);
const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10);
const r4 = (v) => (v == null || !Number.isFinite(v) ? null : Math.round(v * 1e4) / 1e4);

/** series: { dates: string[], closes: number[] } sorted ascending */
async function loadSeries() {
  const S = {};
  for (const inst of instruments.filter((i) => i.yahoo && i.id !== 'US02Y')) {
    try {
      const j = await get(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(inst.yahoo)}?range=2y&interval=1d`);
      const r = j.chart.result[0];
      const day = localDay(r.meta.exchangeTimezoneName);
      const cl = r.indicators.quote[0].close;
      const dates = [], closes = [];
      r.timestamp.forEach((t, i) => { if (cl[i] != null) { dates.push(day(t)); closes.push(cl[i]); } });
      S[inst.id] = { dates, closes };
    } catch (e) { console.warn('backfill: yahoo failed', inst.id, e.message); }
  }
  // VN-Index from VNDirect (Yahoo history is sparse)
  try {
    const now = Math.floor(Date.now() / 1000);
    const j = await get(`https://dchart-api.vndirect.com.vn/dchart/history?resolution=D&symbol=VNINDEX&from=${now - 760 * 86400}&to=${now}`);
    if (j.s === 'ok') S.VNI = { dates: j.t.map((t) => new Date(t * 1000).toISOString().slice(0, 10)), closes: j.c };
  } catch (e) { console.warn('backfill: vndirect failed', e.message); }
  // US 2Y from the Treasury par curve
  try {
    const y = new Date().getUTCFullYear();
    const pts = [];
    for (const yr of [y - 2, y - 1, y]) {
      const csv = await get(`https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/${yr}/all?type=daily_treasury_yield_curve&field_tdr_date_value=${yr}&page&_format=csv`, true, 2);
      const lines = csv.trim().split(/\r?\n/);
      const col = lines[0].split(',').map((h) => h.replace(/"/g, '')).indexOf('2 Yr');
      for (const ln of lines.slice(1)) {
        const c = ln.split(',');
        const [mm, dd, yy] = c[0].split('/');
        const v = parseFloat(c[col]);
        if (Number.isFinite(v)) pts.push([`${yy}-${mm}-${dd}`, v]);
      }
    }
    pts.sort((a, b) => a[0].localeCompare(b[0]));
    S.US02Y = { dates: pts.map((p) => p[0]), closes: pts.map((p) => p[1]) };
  } catch (e) { console.warn('backfill: treasury failed', e.message); }
  return S;
}

function lastIdx(dates, d) {
  let lo = 0, hi = dates.length - 1, best = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (dates[m] <= d) { best = m; lo = m + 1; } else hi = m - 1; }
  return best;
}

function backfill(S) {
  const days = S.SPX?.dates ?? [];
  if (days.length < 60) throw new Error('not enough S&P history for back-fill');
  const kind = Object.fromEntries(instruments.map((i) => [i.id, i.kind]));
  const rows = [];
  for (const d of days.slice(10)) {
    const quotes = {};
    for (const [id, s] of Object.entries(S)) {
      const i = lastIdx(s.dates, d);
      if (i < 1 || Date.parse(d) - Date.parse(s.dates[i]) > 6 * DAY) continue;
      const price = s.closes[i];
      // market closed on d (holiday) → no move that day
      const prevClose = s.dates[i] === d ? s.closes[i - 1] : price;
      const w = s.closes[Math.max(0, lastIdx(s.dates, addDays(d, -7)))];
      const y = kind[id] === 'yield';
      quotes[id] = {
        price, prevClose, change: price - prevClose,
        changePct: y ? price - prevClose : (price / prevClose - 1) * 100,
        change7d: y ? price - w : (price / w - 1) * 100,
        spark: [], marketTime: Date.parse(d), source: 'backfill',
      };
    }
    const r = evaluateRegime(quotes, NAMES, '1d');
    rows.push([d, r.regime, r.confidence, ASSETS.map((a) => r4(quotes[a]?.price)), 'b']);
  }
  return rows;
}

async function main() {
  let prev = null;
  const url = process.env.PREV_HISTORY_URL;
  if (url) { try { prev = await get(url, false, 2); } catch { console.warn('no deployed history yet'); } }
  if (!prev) { try { prev = JSON.parse(await readFile(OUT, 'utf8')); } catch { /* none */ } }

  let rows = prev?.rows ?? [];
  let backfilledAt = prev?.backfilledAt ?? null;
  if (process.argv.includes('--backfill') || rows.length < 50 || prev?.v !== 2) {
    const b = backfill(await loadSeries());
    const live = new Map(rows.filter((r) => r[4] === 'l').map((r) => [r[0], r]));
    rows = b.map((r) => live.get(r[0]) ?? r);
    for (const [d, r] of live) if (!rows.some((x) => x[0] === d)) rows.push(r);
    backfilledAt = Date.now();
    console.log(`back-filled ${b.length} trading days (${b[0][0]} → ${b.at(-1)[0]})`);
  }

  // live row for today's New York trading day
  const snap = JSON.parse(await readFile(SNAP, 'utf8'));
  const now = Date.now();
  const d = nyDate(now);
  const dow = new Date(d + 'T12:00:00Z').getUTCDay();
  if (dow !== 0 && dow !== 6) {
    const r = evaluateRegime(snap.quotes, NAMES, '1d');
    const row = [d, r.regime, r.confidence, ASSETS.map((a) => r4(snap.quotes[a]?.price)), 'l'];
    const i = rows.findIndex((x) => x[0] === d);
    if (i >= 0) rows[i] = row; else rows.push(row);
  }
  rows.sort((a, b) => a[0].localeCompare(b[0]));
  rows = rows.slice(-800); // ≈ 3 years

  // intraday confirmed regime changes (same events as the push channel)
  const changes = prev?.changes ?? [];
  const confirmed = snap.alerts?.regime;
  const lastTo = changes.at(-1)?.to ?? prev?.lastRegime ?? null;
  if (confirmed && lastTo && confirmed !== lastTo) changes.push({ t: now, from: lastTo, to: confirmed });

  const out = { v: 2, updatedAt: now, backfilledAt, assets: ASSETS, rows, changes: changes.slice(-200), lastRegime: confirmed ?? lastTo };
  await mkdir(dirname(OUT), { recursive: true });
  await writeFile(OUT, JSON.stringify(out));
  console.log(`history: ${rows.length} rows (${rows.filter((r) => r[4] === 'l').length} live), ${out.changes.length} changes`);
}

main().catch((e) => { console.error(e); process.exit(1); });
