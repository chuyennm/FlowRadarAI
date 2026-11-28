#!/usr/bin/env node
/**
 * Fed rate cycle → public/data/fed.json (FRED public CSVs + Yahoo monthly S&P 500 / gold)
 * Refreshed at most every ~6h (FRED updates daily); otherwise the deployed copy is carried over.
 *
 * History table: every month since 1983 is classified with the SAME rules as today
 * (src/engine/fedCycle.ts) and the S&P 500 / gold return over the following 12 & 24 months
 * is measured, plus how often a US recession (NBER) started within 24 months.
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { classifyCycle, marketView, sahm, PHASE_ORDER, FED_PHASES } = await import(pathToFileURL(resolve(root, 'src/engine/fedCycle.ts')).href);
const OUT = resolve(root, 'public/data/fed.json');
const UA = 'Mozilla/5.0 (compatible; FlowRadarBot/1.0)';
const FORCE = process.argv.includes('--force');

async function get(url, text = true, tries = 3) {
  let err;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: '*/*' } });
      if (!r.ok) throw new Error(`HTTP ${r.status} ${url}`);
      return text ? await r.text() : await r.json();
    } catch (e) { err = e; await new Promise((s) => setTimeout(s, 1000 * (i + 1))); }
  }
  throw err;
}

async function fred(id) {
  const csv = await get(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${id}`);
  return csv.trim().split(/\r?\n/).slice(1).map((l) => l.split(',')).filter(([, v]) => v && v !== '.').map(([d, v]) => [d, parseFloat(v)]);
}

/** last value with date ≤ d (series sorted) */
function at(series, d) {
  let lo = 0, hi = series.length - 1, best = null;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (series[m][0] <= d) { best = series[m][1]; lo = m + 1; } else hi = m - 1; }
  return best;
}
const ym = (d) => d.slice(0, 7);
const addMonths = (d, n) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCMonth(x.getUTCMonth() + n); return x.toISOString().slice(0, 10); };
const r2 = (v) => (v == null || !Number.isFinite(v) ? null : Math.round(v * 100) / 100);

async function yahooMonthly(sym) {
  const j = await get(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?period1=0&period2=${Math.floor(Date.now() / 1000)}&interval=1mo`, false);
  const r = j.chart.result[0];
  const c = r.indicators.quote[0].close;
  return r.timestamp.map((t, i) => [new Date(t * 1000 + 15 * 86400_000).toISOString().slice(0, 7), c[i]]).filter(([, v]) => v != null);
}

async function main() {
  let prev = null;
  if (process.env.PREV_FED_URL) { try { prev = await get(process.env.PREV_FED_URL, false, 2); } catch { /* first deploy */ } }
  if (!prev) { try { prev = JSON.parse(await readFile(OUT, 'utf8')); } catch { /* none */ } }
  if (prev && prev.moves && !FORCE && Date.now() - prev.updatedAt < 6 * 3600_000) {
    await mkdir(dirname(OUT), { recursive: true });
    await writeFile(OUT, JSON.stringify(prev));
    console.log('fed: fresh enough, carried over');
    return;
  }

  // Policy target: single target until 2008-12-15, then the upper bound of the range
  const [old, upper, dgs2, t10y2y, cpi, core, unrate, usrec] = await Promise.all(
    ['DFEDTAR', 'DFEDTARU', 'DGS2', 'T10Y2Y', 'CPIAUCSL', 'PCEPILFE', 'UNRATE', 'USREC'].map(fred),
  );
  const daily = [...old.filter(([d]) => d < '2008-12-16'), ...upper];
  const points = [];
  for (const [d, v] of daily) if (!points.length || points.at(-1).rate !== v) points.push({ d, rate: v });
  const mid = (d, rate) => (d >= '2008-12-16' ? rate - 0.125 : rate);

  const today = new Date().toISOString().slice(0, 10);
  const cur = classifyCycle(points, today);
  const y2 = dgs2.at(-1);
  const spread = r2(y2[1] - mid(today, cur.rate));
  const yoy = (s) => { const last = s.at(-1); const y = at(s, addMonths(last[0], -12)); return { d: last[0], v: r2((last[1] / y - 1) * 100) }; };
  const ur = unrate.slice(-30).map(([, v]) => v);

  // ── history: classify each month-end since 1983, measure forward returns ──────────────
  const [spx, gold] = await Promise.all([yahooMonthly('^GSPC'), yahooMonthly('GC=F').catch(() => [])]);
  const recM = new Set(usrec.filter(([, v]) => v === 1).map(([d]) => ym(d)));
  const px = (s, m) => s.find((x) => x[0] === m)?.[1] ?? null;
  const spxMap = new Map(spx), goldMap = new Map(gold);
  const months = [];
  for (let d = '1983-01-28'; d <= today; d = addMonths(d, 1)) {
    const c = classifyCycle(points, d);
    if (!c) continue;
    const m = ym(d);
    const f = (map, n) => { const a = map.get(m), b = map.get(ym(addMonths(d, n))); return a && b ? (b / a - 1) * 100 : null; };
    let rec24 = null;
    if (addMonths(d, 24) <= today) { rec24 = false; for (let k = 1; k <= 24; k++) if (recM.has(ym(addMonths(d, k)))) { rec24 = true; break; } }
    months.push({ m, phase: c.phase, spx12: f(spxMap, 12), spx24: f(spxMap, 24), gold12: f(goldMap, 12), rec24 });
  }
  const agg = (vals) => { const v = vals.filter((x) => x != null); return v.length ? { avg: r2(v.reduce((s, x) => s + x, 0) / v.length), up: r2(v.filter((x) => x > 0).length / v.length), n: v.length } : null; };
  const stats = PHASE_ORDER.map((p) => {
    const rows = months.filter((x) => x.phase === p);
    const rec = rows.filter((x) => x.rec24 != null);
    return {
      phase: p, months: rows.length,
      spx12: agg(rows.map((x) => x.spx12)), spx24: agg(rows.map((x) => x.spx24)), gold12: agg(rows.map((x) => x.gold12)),
      recession24: rec.length ? r2(rec.filter((x) => x.rec24).length / rec.length) : null,
    };
  });

  // ── past cycles since 1983 (direction runs) ─────────────────────────────────────────
  const moves = [];
  for (let i = 1; i < points.length; i++) moves.push({ d: points[i].d, from: points[i - 1].rate, to: points[i].rate, dir: Math.sign(points[i].rate - points[i - 1].rate) });
  const cycles = [];
  for (const mv of moves.filter((x) => x.d >= '1983-01-01')) {
    const c = cycles.at(-1);
    if (c && c.dir === mv.dir) { c.end = mv.d; c.to = mv.to; c.moves++; } else cycles.push({ dir: mv.dir, start: mv.d, end: mv.d, from: mv.from, to: mv.to, moves: 1 });
  }
  for (const c of cycles) {
    const sm = ym(c.start);
    const a = spxMap.get(sm), b = spxMap.get(ym(addMonths(c.start, 12))), b2 = spxMap.get(ym(addMonths(c.start, 24)));
    c.spx12 = a && b ? r2((b / a - 1) * 100) : null;
    c.spx24 = a && b2 ? r2((b2 / a - 1) * 100) : null;
    let rec = false;
    for (let k = -3; k <= 18; k++) if (recM.has(ym(addMonths(c.start, k)))) { rec = true; break; }
    c.recession = rec;
    c.bp = Math.round((c.to - c.from) * 100);
  }

  // ── chart: monthly policy rate & 2Y since 1990, recession months ────────────────────
  const chart = [];
  for (let d = '1990-01-15'; d <= today; d = addMonths(d, 1)) {
    const end = addMonths(d, 1) > today ? today : addMonths(d, 1);
    chart.push([ym(d), at(daily, end), r2(at(dgs2, end)), recM.has(ym(d)) ? 1 : 0, classifyCycle(points, end)?.phase ?? null]);
  }

  const out = {
    v: 1,
    updatedAt: Date.now(),
    current: {
      ...cur,
      rangeLow: today >= '2008-12-16' ? cur.rate - 0.25 : null,
      y2: { d: y2[0], v: y2[1] },
      spread,
      market: marketView(spread),
      curve: { d: t10y2y.at(-1)[0], v: t10y2y.at(-1)[1], minLast24m: r2(Math.min(...t10y2y.slice(-520).map(([, v]) => v))) },
      cpi: yoy(cpi),
      corePce: yoy(core),
      unrate: { d: unrate.at(-1)[0], v: unrate.at(-1)[1], chg12m: r2(unrate.at(-1)[1] - at(unrate, addMonths(unrate.at(-1)[0], -12))) },
      sahm: sahm(ur),
      inRecession: recM.has(ym(usrec.at(-1)[0])),
    },
    stats,
    cycles: cycles.slice(-16),
    moves: moves.filter((x) => x.d >= '2015-01-01').map((x) => [x.d, Math.round((x.to - x.from) * 100)]),
    chart,
    sources: 'FRED (St. Louis Fed): DFEDTAR, DFEDTARU, DGS2, T10Y2Y, CPIAUCSL, PCEPILFE, UNRATE, USREC · Yahoo: ^GSPC, GC=F',
  };
  await mkdir(dirname(OUT), { recursive: true });
  await writeFile(OUT, JSON.stringify(out));

  // Push when the Fed cycle phase changes (regime channel) — rare, high value
  const was = prev?.current?.phase;
  if (was && was !== cur.phase && !process.argv.includes('--dry-run')) {
    try {
      const cfg = JSON.parse(await readFile(resolve(root, 'src/data/alertConfig.json'), 'utf8'));
      const P = FED_PHASES[cur.phase];
      const r = await fetch(cfg.server, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: cfg.channels.find((c) => c.id === 'regime').topic,
          title: `🏦 Fed đổi pha: ${FED_PHASES[was].short} → ${P.short}`,
          message: `${P.emoji} ${P.vi}
Lãi suất ${cur.rate}% · lần gần nhất ${cur.lastMove.bp > 0 ? '+' : ''}${cur.lastMove.bp}bp (${cur.lastMove.d})
${P.stocks}`,
          tags: ['bank'], priority: 4, click: `${cfg.appUrl}#fed`,
          actions: [{ action: 'view', label: 'Xem chu kỳ Fed', url: `${cfg.appUrl}#fed` }],
        }),
      });
      console.log('fed phase push', r.status);
    } catch (e) { console.warn('fed push failed', e.message); }
  }
  console.log(`fed: ${cur.phase} rate ${cur.rate}% (last ${cur.lastMove.bp}bp ${cur.lastMove.d}) · 2Y−FF ${spread} · ${(JSON.stringify(out).length / 1024).toFixed(0)}KB`);
}

main().catch((e) => { console.error(e); process.exit(1); });
