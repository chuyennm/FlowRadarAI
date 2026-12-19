#!/usr/bin/env node
/**
 * Big-money gold positioning → public/data/gold-funds.json
 *   ETF: tonnes held each day by GLD and GLDM (State Street / World Gold Council archive, .xlsx)
 *        + Huaan Gold ETF 518880 (Shanghai Stock Exchange daily share count × ~0.0095 g/share, estimate)
 *   COT: COMEX gold "Managed Money" longs/shorts (CFTC disaggregated report, weekly)
 * Only the last ~30 sessions and one year of weekly reports are published.
 * Re-fetched hourly (next run if a source failed); each source keeps its previous values if it fails.
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { inflateRawSync } from 'node:zlib';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = resolve(dirname(fileURLToPath(import.meta.url)), '../public/data/gold-funds.json');
const UA = 'Mozilla/5.0 (compatible; FlowRadarBot/1.0)';
const BASE = process.env.PREV_BASE_URL;
const FORCE = process.argv.includes('--force');
const FUNDS = ['GLD', 'GLDM'];

async function get(url, tries = 3, headers = {}) {
  let err;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA, ...headers }, signal: AbortSignal.timeout(60_000) });
      if (!r.ok) throw new Error(`HTTP ${r.status} ${url}`);
      return Buffer.from(await r.arrayBuffer());
    } catch (e) { err = e; if (i < tries - 1) await new Promise((s) => setTimeout(s, 1000 * (i + 1))); }
  }
  throw err;
}

/** Minimal zip reader (xlsx and CFTC archives): entry name → text */
function unzip(buf, want) {
  const end = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  if (end < 0) throw new Error('not a zip file');
  const out = {};
  let p = buf.readUInt32LE(end + 16);
  for (let i = buf.readUInt16LE(end + 10); i > 0; i--) {
    const method = buf.readUInt16LE(p + 10), size = buf.readUInt32LE(p + 20);
    const nl = buf.readUInt16LE(p + 28), xl = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), at = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nl);
    if (want(name)) {
      const s = at + 30 + buf.readUInt16LE(at + 26) + buf.readUInt16LE(at + 28);
      const raw = buf.subarray(s, s + size);
      out[name] = (method === 8 ? inflateRawSync(raw) : raw).toString('utf8');
    }
    p += 46 + nl + xl + cl;
  }
  return out;
}

const MON = { Jan: '01', Feb: '02', Mar: '03', Apr: '04', May: '05', Jun: '06', Jul: '07', Aug: '08', Sep: '09', Oct: '10', Nov: '11', Dec: '12' };

async function holdings(id) {
  const z = unzip(await get(`https://api.spdrgoldshares.com/api/v1/historical-archive?product=${id.toLowerCase()}&exchange=NYSE&lang=en`),
    (n) => n === 'xl/sharedStrings.xml' || /^xl\/worksheets\/sheet\d+\.xml$/.test(n));
  const strings = [...z['xl/sharedStrings.xml'].matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => [...m[1].matchAll(/<t[^>]*>([^<]*)/g)].map((x) => x[1]).join(''));
  for (const [name, xml] of Object.entries(z)) {
    if (!name.includes('worksheets')) continue;
    const rows = [...xml.matchAll(/<row [^>]*>([\s\S]*?)<\/row>/g)].map((m) => Object.fromEntries(
      [...m[1].matchAll(/<c r="([A-Z]+)\d+"([^>]*)><v>([^<]*)<\/v>/g)].map((c) => [c[1], / t="s"/.test(c[2]) ? strings[+c[3]] : c[3]])));
    const head = rows.find((r) => Object.values(r).includes('Tonnes of Gold'));
    if (!head) continue;
    const col = (label) => Object.keys(head).find((k) => head[k] === label);
    const cd = col('Date'), ct = col('Tonnes of Gold');
    const out = [];
    for (const r of rows) {
      const m = /^(\d{2})-([A-Z][a-z]{2})-(\d{4})$/.exec(r[cd] ?? '');
      const t = Number(r[ct]); // "US Holiday" → NaN
      if (m && MON[m[2]] && t > 0) out.push([`${m[3]}-${MON[m[2]]}-${m[1]}`, Math.round(t * 100) / 100]);
    }
    if (out.length > 100) {
      out.sort((a, b) => a[0].localeCompare(b[0]));
      // the archive lags by up to a day or more: append the figure shown on the fund's own page when newer
      try {
        const t = JSON.parse((await get(`https://api.spdrgoldshares.com/api/v1/data?product=${id.toLowerCase()}&exchange=NYSE&lang=en`, 2)).toString('utf8')).data.total_tonnes;
        const at = new Date(`${t.date} UTC`).toISOString().slice(0, 10);
        const v = Number(t.value.replace(/,/g, ''));
        if (v > 0 && at > out.at(-1)[0]) out.push([at, v]);
      } catch (e) { console.warn(`${id}: latest figure unavailable, archive only:`, e.message); }
      return out;
    }
  }
  throw new Error(`${id}: tonnes column not found`);
}

/** Shares (in 10,000s) → tonnes. 0.01 g per share at the 2013 launch, less fees since (checked against price: ≈0.0095) */
const HUAAN_T = 1e4 * 0.0095 / 1e6;
async function huaan(prev) {
  const have = new Map(prev);
  const dates = [];
  for (let t = Date.now() - (prev.length >= 25 ? 10 : 48) * 86400_000; t <= Date.now() + 8 * 3600_000; t += 86400_000) {
    const d = new Date(t + 8 * 3600_000); // Shanghai date
    const s = d.toISOString().slice(0, 10);
    if (d.getUTCDay() % 6 && (!have.has(s) || s === prev.at(-1)[0]) && s <= new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10)) dates.push(s);
  }
  for (const d of dates) {
    const j = JSON.parse((await get(`https://query.sse.com.cn/commonQuery.do?sqlId=COMMON_SSE_ZQPZ_ETFZL_XXPL_ETFGM_SEARCH_L&isPagination=false&STAT_DATE=${d}`, 2, { Referer: 'https://www.sse.com.cn/' })).toString('utf8'));
    if (!Array.isArray(j.result)) throw new Error(`SSE ${d}: ${j.error ?? 'no result'}`);
    const v = Number(j.result.find((x) => x.SEC_CODE === '518880')?.TOT_VOL); // absent on holidays / before publication
    if (v > 0) have.set(d, Math.round(v * HUAAN_T * 1000) / 1000);
  }
  return [...have].sort((a, b) => a[0].localeCompare(b[0])).slice(-31);
}

/** COMEX gold (088691) rows; commas only appear outside the quoted market name */
const cotRows = (txt) => txt.split(/\r?\n/).filter((l) => l.startsWith('"GOLD - COMMODITY EXCHANGE')).map((l) => l.replace(/^"[^"]*"/, '').split(',').map((x) => x.trim()))
  .filter((c) => c[3] === '088691').map((c) => [c[2].slice(0, 10), +c[13], +c[14]])
  .filter((r) => /^\d{4}-\d\d-\d\d$/.test(r[0]) && Number.isFinite(r[1]) && Number.isFinite(r[2]));

async function cot(prev) {
  const merge = (...sets) => [...new Map(sets.flat().map((r) => [r[0], r])).values()].sort((a, b) => a[0].localeCompare(b[0])).slice(-52);
  const now = cotRows((await get('https://www.cftc.gov/dea/newcot/f_disagg.txt')).toString('utf8'));
  if (!now.length) throw new Error('COT: gold row not found');
  const gap = prev.length ? (Date.parse(now.at(-1)[0]) - Date.parse(prev.at(-1)[0])) / 86400_000 : Infinity;
  if (prev.length >= 40 && gap <= 9) return merge(prev, now);
  const y = new Date().getUTCFullYear();
  const past = [];
  for (const yr of [y - 1, y]) {
    try { past.push(...cotRows(Object.values(unzip(await get(`https://www.cftc.gov/files/dea/history/fut_disagg_txt_${yr}.zip`, 2), (n) => /\.txt$/i.test(n)))[0])); } catch (e) { console.warn(`COT ${yr}`, e.message); }
  }
  return merge(prev, past, now);
}

let prev = null;
if (BASE) { try { prev = JSON.parse((await get(`${BASE}gold-funds.json`, 2)).toString('utf8')); } catch { /* first deploy */ } }
if (!prev) { try { prev = JSON.parse(await readFile(OUT, 'utf8')); } catch { /* none */ } }

let out = prev;
if (FORCE || !prev || Object.keys(prev.err ?? {}).length || Date.now() - prev.updatedAt > 55 * 60_000) {
  const next = { v: 1, updatedAt: Date.now(), etf: { ...(prev?.etf ?? {}) }, p90: prev?.p90 ?? 5, cot: prev?.cot ?? [], err: {}, okAt: { ...(prev?.okAt ?? {}) } }; // okAt: last successful fetch per source
  let ok = 0;
  const fail = (src, e) => { next.err[src] = `${e.message} ${e.cause?.code ?? e.cause?.message ?? ''}`.trim().slice(0, 160); console.warn(`${src} failed, keeping previous:`, next.err[src]); };
  try {
    const all = await Promise.all(FUNDS.map(holdings));
    const maps = all.map((r) => new Map(r));
    const total = all[0].filter(([d]) => maps.every((m) => m.has(d))).map(([d]) => maps.reduce((a, m) => a + m.get(d), 0)).slice(-253);
    const abs = total.slice(1).map((t, i) => Math.abs(t - total[i])).sort((a, b) => a - b);
    next.p90 = Math.round(abs[Math.floor(abs.length * 0.9)] * 100) / 100;
    FUNDS.forEach((id, i) => { next.etf[id] = all[i].slice(-31); });
    next.okAt.us = Date.now(); ok++;
  } catch (e) { fail('us', e); }
  try { next.etf.HUAAN = await huaan(next.etf.HUAAN ?? []); next.okAt.huaan = Date.now(); ok++; } catch (e) { fail('huaan', e); }
  try { next.cot = await cot(next.cot); next.okAt.cot = Date.now(); ok++; } catch (e) { fail('cot', e); }
  if (ok) out = next;
}
if (out) {
  await mkdir(dirname(OUT), { recursive: true });
  await writeFile(OUT, JSON.stringify(out));
  console.log(`gold-funds: ${Object.entries(out.etf).map(([k, r]) => `${k} ${r.at(-1)?.join(' ')}t`).join(' · ')} · p90 ${out.p90}t · COT ${out.cot.length} (${out.cot.at(-1)?.join(' ')})${out === prev ? ' (carried over)' : ''}`);
}
