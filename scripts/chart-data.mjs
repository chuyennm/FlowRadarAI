#!/usr/bin/env node
/**
 * Price history for the cross-market chart → public/data/chart-1d.json & chart-1h.json
 *   1d: ~2 years of daily closes for every instrument (+ USD/VND), keyed by trading date
 *   1h: ~3 months of hourly closes (unix seconds)
 * Rebuilt at most every ~55 min (carried over from the deployed copy otherwise);
 * the app appends the live snapshot price as the last point.
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const instruments = JSON.parse(await readFile(resolve(root, 'src/data/instruments.json'), 'utf8'));
const OUT = (tf) => resolve(root, `public/data/chart-${tf}.json`);
const UA = 'Mozilla/5.0 (compatible; FlowRadarBot/1.0)';
const DAY = 86400_000;
const FORCE = process.argv.includes('--force');
const BASE = process.env.PREV_BASE_URL; // https://<owner>.github.io/<repo>/data/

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
const r5 = (v) => Math.round(v * 1e5) / 1e5;

async function prevFile(tf) {
  if (BASE) { try { return await get(`${BASE}chart-${tf}.json`, false, 2); } catch { /* first deploy */ } }
  try { return JSON.parse(await readFile(OUT(tf), 'utf8')); } catch { return null; }
}

/** Yahoo symbols: all instruments + USD/VND (US02Y comes from the Treasury for daily) */
const SYMS = [...instruments.filter((i) => i.yahoo).map((i) => [i.id, i.yahoo]), ['USDVND', 'VND=X']];

async function yahoo(sym, range, interval, daily) {
  const j = await get(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=${range}&interval=${interval}`);
  const r = j.chart.result[0];
  const off = (r.meta.gmtoffset ?? 0) * 1000;
  const c = r.indicators.quote[0].close;
  const out = [];
  r.timestamp.forEach((t, i) => {
    if (c[i] == null) return;
    out.push([daily ? new Date(t * 1000 + off).toISOString().slice(0, 10) : t, r5(c[i])]);
  });
  // daily bars: keep the last value per date (Yahoo sometimes adds a live bar)
  if (daily) return [...new Map(out).entries()];
  return out;
}

async function buildDaily() {
  const series = {};
  for (const [id, sym] of SYMS) {
    if (id === 'US02Y') continue;
    try { series[id] = await yahoo(sym, '2y', '1d', true); } catch (e) { console.warn('1d', id, e.message); }
  }
  try {
    const now = Math.floor(Date.now() / 1000);
    const j = await get(`https://dchart-api.vndirect.com.vn/dchart/history?resolution=D&symbol=VNINDEX&from=${now - 740 * 86400}&to=${now}`);
    if (j.s === 'ok') series.VNI = j.t.map((t, i) => [new Date(t * 1000).toISOString().slice(0, 10), j.c[i]]);
  } catch (e) { console.warn('1d VNI', e.message); }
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
    const cut = new Date(Date.now() - 740 * DAY).toISOString().slice(0, 10);
    series.US02Y = pts.filter((p) => p[0] >= cut).sort((a, b) => a[0].localeCompare(b[0]));
  } catch (e) { console.warn('1d US02Y', e.message); }
  return series;
}

async function buildHourly() {
  const series = {};
  for (const [id, sym] of SYMS) {
    if (id === 'US02Y' || id === 'VNI') continue;
    try { series[id] = await yahoo(sym, '3mo', '1h', false); } catch (e) { console.warn('1h', id, e.message); }
  }
  try {
    const now = Math.floor(Date.now() / 1000);
    const j = await get(`https://dchart-api.vndirect.com.vn/dchart/history?resolution=60&symbol=VNINDEX&from=${now - 92 * 86400}&to=${now}`);
    if (j.s === 'ok') series.VNI = j.t.map((t, i) => [t, j.c[i]]);
  } catch (e) { console.warn('1h VNI', e.message); }
  return series;
}

for (const tf of ['1d', '1h']) {
  const prev = await prevFile(tf);
  let out = prev;
  if (FORCE || !prev || Date.now() - prev.updatedAt > 55 * 60_000) {
    const series = tf === '1d' ? await buildDaily() : await buildHourly();
    // keep previous series for anything that failed this round
    for (const [k, v] of Object.entries(prev?.series ?? {})) if (!series[k]?.length) series[k] = v;
    if (Object.keys(series).length >= 10) out = { v: 1, tf, updatedAt: Date.now(), series };
    else console.warn(`chart ${tf}: too few series, keeping previous`);
  }
  if (!out) continue;
  await mkdir(dirname(OUT(tf)), { recursive: true });
  await writeFile(OUT(tf), JSON.stringify(out));
  console.log(`chart-${tf}: ${Object.keys(out.series).length} series · ${(JSON.stringify(out).length / 1024).toFixed(0)}KB${out === prev ? ' (carried over)' : ''}`);
}
