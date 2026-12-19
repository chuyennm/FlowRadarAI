#!/usr/bin/env node
/**
 * Push alerts (runs in GitHub Actions right after fetch-snapshot.mjs).
 * Re-uses the exact same TypeScript engine as the app (Node ≥ 23 strips types natively),
 * publishes to ntfy.sh topics and persists de-duplication state inside snapshot.json.
 *
 *   node scripts/alerts.mjs            → evaluate & send
 *   node scripts/alerts.mjs --dry-run  → print what would be sent
 *   node scripts/alerts.mjs --test     → send one test message to every channel
 */
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const imp = (p) => import(pathToFileURL(resolve(root, p)).href);
const { evaluateRegime } = await imp('src/engine/regimeEngine.ts');
const { evaluatePatterns } = await imp('src/engine/patterns.ts');
const { REGIMES, headline } = await imp('src/engine/regimeCopy.ts');
const { newsInfo } = await imp('src/data/newsGlossary.ts');
const { assessForeign, finalRows } = await imp('src/engine/foreignFlow.ts');
const { analyzeGold } = await imp('src/engine/goldAnalysis.ts');
const { assessFunds, usNet, isExpiry, HUGE_T } = await imp('src/engine/goldFunds.ts');
const cfg = JSON.parse(await readFile(resolve(root, 'src/data/alertConfig.json'), 'utf8'));
const instruments = JSON.parse(await readFile(resolve(root, 'src/data/instruments.json'), 'utf8'));
const NAMES = Object.fromEntries(instruments.map((i) => [i.id, i.short]));
const SNAP = resolve(root, 'public/data/snapshot.json');

const DRY = process.argv.includes('--dry-run');
const TEST = process.argv.includes('--test');
const topic = (id) => cfg.channels.find((c) => c.id === id).topic;
const vnTime = (t) => new Date(t).toLocaleTimeString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', hour12: false });

async function publish(channel, { title, message, tags = [], priority = 3, click = cfg.appUrl }) {
  const body = { topic: topic(channel), title, message, tags, priority, click, actions: [{ action: 'view', label: 'Mở FlowRadar', url: click }] };
  if (DRY) { console.log(`[dry-run → ${channel}]`, title, '\n ', message.replace(/\n/g, '\n  ')); return; }
  const r = await fetch(cfg.server, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(`ntfy ${r.status}: ${await r.text()}`);
  console.log(`sent → ${channel}: ${title}`);
}

if (TEST) {
  for (const c of cfg.channels) {
    await publish(c.id, { title: `${c.emoji} FlowRadar – thử kênh "${c.name}"`, message: 'Bạn đã đăng ký thành công. Thông báo thật sẽ đến khi có sự kiện.', tags: ['white_check_mark'], priority: 2 });
  }
  process.exit(0);
}

const snap = JSON.parse(await readFile(SNAP, 'utf8'));
const now = Date.now();
const st = {
  regime: null, candidate: null, candidateHits: 0,
  sentNews: {}, activePatterns: [], patternSentAt: {}, healthSent: {}, foreignSent: null, goldSent: {}, fundsSide: null, fundsBig: null,
  ...(snap.alerts ?? {}),
};
const out = [];

// ── 1. Regime change (confirmed on 2 consecutive runs, ≈ 15–30 min) ─────────────────────
const r = evaluateRegime(snap.quotes, NAMES, '1d');
if (!st.regime) {
  st.regime = r.regime; // first run: establish baseline silently
} else if (r.regime !== st.regime) {
  st.candidateHits = st.candidate === r.regime ? st.candidateHits + 1 : 1;
  st.candidate = r.regime;
  if (st.candidateHits >= 2) {
    const from = REGIMES[st.regime], to = REGIMES[r.regime];
    out.push(['regime', {
      title: `${to.emoji} Đổi pha: ${from.title} → ${to.title}`,
      message: `${to.vi} · tin cậy ${r.confidence}%\n➜ ${headline(r)}\n${to.verdict}`,
      tags: ['rotating_light'],
      priority: r.regime === 'CASH_IS_KING' || r.regime === 'STAGFLATION' ? 5 : 4,
    }]);
    st.regime = r.regime;
    st.candidate = null;
    st.candidateHits = 0;
  }
} else {
  st.candidate = null;
  st.candidateHits = 0;
}

// ── 2. USD red-folder news in the next ~45 minutes (grouped by release time) ───────────
const upcoming = (snap.calendar?.events ?? []).filter(
  (e) => e.country === 'USD' && e.impact === 'High' && e.t > now && e.t <= now + 45 * 60_000 && !st.sentNews[`${e.title}|${e.t}`],
);
const byTime = new Map();
for (const e of upcoming) byTime.set(e.t, [...(byTime.get(e.t) ?? []), e]);
for (const [t, list] of byTime) {
  const mins = Math.round((t - now) / 60_000);
  out.push(['news', {
    title: `⏰ ${vnTime(t)} tin đỏ USD (còn ~${mins} phút)`,
    message: list.map((e) => {
      const info = newsInfo(e.title);
      return `• ${info?.vi ?? e.title} — DB ${e.forecast || '—'} · Trước ${e.previous || '—'}${info?.hot ? `\n  ${info.hot}` : ''}`;
    }).join('\n') + `\nPha hiện tại: ${REGIMES[r.regime].title}`,
    tags: ['alarm_clock', 'us'],
    priority: 4,
  }]);
  for (const e of list) st.sentNews[`${e.title}|${e.t}`] = now;
}
for (const [k, at] of Object.entries(st.sentNews)) if (now - at > 4 * 86400_000) delete st.sentNews[k];

// ── 3. Warning patterns that just appeared (12h cool-down per pattern) ──────────────────
const active = evaluatePatterns(snap.quotes).filter((p) => p.result.active && p.tag === 'Cảnh báo');
const fresh = active.filter((p) => !st.activePatterns.includes(p.id) && now - (st.patternSentAt[p.id] ?? 0) > 12 * 3600_000);
if (fresh.length && st.activePatterns !== null && snap.alerts) {
  out.push(['pattern', {
    title: fresh.length === 1 ? `${fresh[0].emoji} ${fresh[0].name}` : `⚠️ ${fresh.length} pattern cảnh báo mới`,
    message: fresh.map((p) => `${p.emoji} ${p.name}\n  ${p.result.detail}\n  ${p.meaning}`).join('\n'),
    tags: ['warning'],
    priority: 4,
  }]);
  for (const p of fresh) st.patternSentAt[p.id] = now;
}
st.activePatterns = active.map((p) => p.id);

// ── 4. Data health: a source failing ≥ 60 min → one alert; recovery → one "OK" note ─────
const SRC = {
  'gold-api': 'Gold-API (vàng spot)', vndirect: 'VNDirect (VN-Index)', treasury: 'US Treasury (lợi suất 2Y, đường cong)',
  coingecko: 'CoinGecko (USDT.D)', calendar: 'ForexFactory (lịch tin)', vcb: 'Vietcombank (tỷ giá)',
  'yahoo:USDVND': 'Yahoo (USD/VND)', pnj: 'PNJ (giá vàng SJC)', foreign: 'VNDirect (khối ngoại)',
};
const srcName = (k) => SRC[k] ?? (k.startsWith('quote:') ? `Giá ${NAMES[k.slice(6)] ?? k.slice(6)}` : k);
const failing = snap.health?.failing ?? {};
const longFail = Object.entries(failing).filter(([k, since]) => now - since >= 60 * 60_000 && !st.healthSent[k]).map(([k]) => k);
const recovered = Object.keys(st.healthSent).filter((k) => !failing[k]);
if (longFail.length) {
  out.push(['health', {
    title: `🩺 ${longFail.length} nguồn dữ liệu lỗi > 1 giờ`,
    message: longFail.map((k) => `• ${srcName(k)} — từ ${vnTime(failing[k])}`).join('\n') + '\nApp đang hiển thị giá trị cũ cho các mục này.',
    tags: ['warning'], priority: 3,
  }]);
  for (const k of longFail) st.healthSent[k] = now;
}
if (recovered.length) {
  out.push(['health', {
    title: '✅ Nguồn dữ liệu đã khôi phục',
    message: recovered.map((k) => `• ${srcName(k)}`).join('\n'),
    tags: ['white_check_mark'], priority: 2,
  }]);
  for (const k of recovered) delete st.healthSent[k];
}
if (snap.health?.keptPrevious) console.warn('snapshot kept previous values (too few fresh quotes)');

// ── 5. Foreign investors on HOSE: unusually strong net day or a long streak (after close) ──
const flow = assessForeign(finalRows(snap.vn?.foreign?.rows ?? [], now));
if (flow && flow.d !== st.foreignSent && now - Date.parse(flow.d) < 4 * 86400_000 && (flow.strong || flow.streakAlert)) {
  const ty = (v) => `${v >= 0 ? '+' : '−'}${Math.round(Math.abs(v) / 1e9).toLocaleString('vi-VN')} tỷ`;
  const buy = flow.side === 'BUY';
  const verb = buy ? 'mua ròng' : 'bán ròng';
  const day = flow.d.split('-').reverse().slice(0, 2).join('/');
  const lines = [`Phiên ${day} (HOSE): ${ty(flow.net)}`];
  if (flow.strong) {
    lines.push(`Gấp ${flow.ratio.toFixed(1)} lần mức thường lệ 20 phiên${flow.biggestIn >= 10 ? ` · lớn nhất trong ${flow.biggestIn} phiên` : ''}`);
  }
  if (flow.streak >= 3) lines.push(`Chuỗi ${verb} ${flow.streak} phiên liên tiếp: ${ty(flow.streakSum)}`);
  lines.push(`5 phiên: ${ty(flow.sum5)} · 20 phiên: ${ty(flow.sum20)}`);
  const vni = snap.quotes.VNI, dxy = snap.quotes.DXY, usd = snap.vn?.usdvnd;
  const pc = (v) => (v == null ? '?' : `${v >= 0 ? '+' : ''}${v.toFixed(2)}%`);
  if (vni) lines.push(`VN-Index ${Math.round(vni.price)} (${pc(vni.changePct)}) · DXY 7 ngày ${pc(dxy?.change7d)} · USD/VND ${pc(usd?.change7d)}`);
  out.push(['vn', {
    title: flow.strong
      ? `${buy ? '🟢' : '🔴'} Khối ngoại ${verb} MẠNH ${ty(flow.net)}`
      : `${buy ? '🟢' : '🔴'} Khối ngoại ${verb} ${flow.streak} phiên liên tiếp`,
    message: lines.join('\n'),
    tags: [buy ? 'chart_with_upwards_trend' : 'chart_with_downwards_trend'],
    priority: flow.strong ? 4 : 3,
    click: `${cfg.appUrl}#vietnam`,
  }]);
  st.foreignSent = flow.d;
}

// ── 6. Gold: price reaching a scenario zone, 20-day break, unusual range (market open only) ─
try {
  const gold = JSON.parse(await readFile(resolve(root, 'public/data/gold.json'), 'utf8'));
  const q = snap.quotes.XAU;
  const open = q && !q.stale && now - q.marketTime < 2 * 3600_000 && now - gold.updatedAt < 3 * 86400_000;
  if (open) {
    const g = analyzeGold(gold, q.price, q.basis ?? 1);
    const n = (v) => Math.round(v).toLocaleString('en-US');
    const today = new Date(now).toISOString().slice(0, 10);
    const once = (k) => { if (st.goldSent[k] === today) return false; st.goldSent[k] = today; return true; };
    const TR = { UP: '▲ tăng', DOWN: '▼ giảm', RANGE: '↔ đi ngang' };
    const ctx = `Tháng ${TR[g.m.trend]} · Tuần ${TR[g.w.trend]} · Ngày ${TR[g.d.trend]}`;
    const send = (title, lines, priority) => out.push(['gold', { title, message: [...lines, ctx].join('\n'), tags: ['moneybag'], priority, click: `${cfg.appUrl}#gold` }]);
    for (const s of g.scenarios) {
      if (s.inZone && g.stance !== 'STAND_ASIDE' && once(`zone-${s.side}`)) {
        send(`🎯 Vàng ${n(q.price)} vào vùng ${s.side === 'BUY' ? 'MUA' : 'BÁN'} ${n(s.zone[0])}–${n(s.zone[1])}`,
          [`Kịch bản sai nếu qua ${n(s.stop)} · mục tiêu ${n(s.target)} · lời:lỗ ${s.rr.toFixed(1)}:1`, 'Chờ nến xác nhận, kiểm tra checklist trước khi vào.'], 4);
      }
    }
    if (q.price > g.d.hi20 && once('break-up')) send(`⚡ Vàng ${n(q.price)} vượt đỉnh 20 ngày (${n(g.d.hi20)})`, ['Breakout — đừng đuổi giá, chờ phản ứng quanh đỉnh cũ.'], 4);
    if (q.price < g.d.lo20 && once('break-down')) send(`⚡ Vàng ${n(q.price)} thủng đáy 20 ngày (${n(g.d.lo20)})`, ['Breakdown — không bắt đáy khi chưa có tín hiệu.'], 4);
    if (g.dayMoveAtr >= 1.5 && once('spike')) send(`🌪️ Vàng biến động mạnh ${g.dayMove >= 0 ? '+' : ''}${g.dayMove.toFixed(2)}%`, [`Biên độ gấp ${g.dayMoveAtr.toFixed(1)} lần bình thường — dễ quét dừng lỗ, giảm khối lượng.`], 4);
  }
} catch (e) { console.warn('gold alerts skipped', e.message); }

// ── 7. Gold funds: several funds on the same side for days → one push when it starts ────────
try {
  const data = JSON.parse(await readFile(resolve(root, 'public/data/gold-funds.json'), 'utf8'));
  const f = assessFunds(data);
  const c = f?.consensus?.strong ? f.consensus : null;
  if (f && now - Date.parse(f.days[0].d) < 5 * 86400_000) {
    if (c && st.fundsSide !== c.side) {
      const t = (v) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(1)} tấn`;
      const verb = c.side === 'BUY' ? 'MUA' : 'BÁN';
      out.push(['gold', {
        title: `🏦 ${c.funds.length} quỹ vàng cùng ${verb} ${c.sessions} phiên liên tiếp`,
        message: [
          ...c.funds.map((k) => `• ${k === 'HUAAN' ? 'Huaan (Trung Quốc)' : k}: ${t(data.etf[k].at(-1)[1] - data.etf[k].at(-1 - Math.abs(f.runs[k]))[1])} trong ${Math.abs(f.runs[k])} phiên`),
          `Cộng các quỹ, 7 phiên: ${t(f.sum7)}`,
          'Lưu ý: kiểm chứng 2023–2026 cho thấy tín hiệu này thường đến sau khi giá đã chạy. Đừng đuổi giá.',
        ].join('\n'),
        tags: ['bank'], priority: 4, click: `${cfg.appUrl}#gold`,
      }]);
    }
    st.fundsSide = c?.side ?? null;
    const us = f.days.find((x) => x.by.GLD != null);
    if (us && Math.abs(usNet(us)) >= HUGE_T && st.fundsBig !== us.d) {
      const t = (v) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(1)} tấn`;
      out.push(['gold', {
        title: `🏦 Quỹ SPDR ${usNet(us) > 0 ? 'MUA' : 'BÁN'} mạnh ${t(usNet(us))} vàng`,
        message: [
          `Phiên ${us.d.split('-').reverse().slice(0, 2).join('/')}: GLD ${t(us.by.GLD)} · GLDM ${t(us.by.GLDM ?? 0)}`,
          `GLD đang giữ ${data.etf.GLD.at(-1)[1].toFixed(0)} tấn · cộng các quỹ, 7 phiên: ${t(f.sum7)}`,
          ...(isExpiry(us.d) ? ['Trùng ngày đáo hạn quyền chọn: có thể do kỹ thuật, chưa chắc là dòng tiền mới.'] : []),
          'Lưu ý: trong quá khứ các phiên lớn như vậy không cho biết giá sẽ lên hay xuống. Đừng đuổi giá.',
        ].join('\n'),
        tags: ['bank'], priority: 4, click: `${cfg.appUrl}#gold`,
      }]);
      st.fundsBig = us.d;
    }
  }
} catch (e) { console.warn('gold fund alerts skipped', e.message); }

// ── send & persist ──────────────────────────────────────────────────────────────────────
let failed = 0;
for (const [ch, msg] of out) {
  try { await publish(ch, msg); } catch (e) { failed++; console.warn(e.message); }
}
if (!out.length) console.log(`no alerts (regime ${r.regime} ${r.confidence}%, candidate ${st.candidate ?? '-'})`);
if (!DRY) {
  snap.alerts = { ...st, checkedAt: now };
  await writeFile(SNAP, JSON.stringify(snap));
}
if (failed) process.exitCode = 0; // never fail the deploy because of a push error
