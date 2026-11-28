import { useMemo, useState } from 'react';
import type { CalendarEvent } from '../types';
import { FED_PHASES, PHASE_ORDER } from '../engine/fedCycle';
import type { FedData } from '../services/staticData';
import { num, signed } from '../utils/format';

const vnDate = (d: string) => d.split('-').reverse().join('/');
const pctC = (v: number | null | undefined) => (v == null ? 'text-slate-500' : v > 0 ? 'text-emerald-400' : 'text-rose-400');

function nextFomc(events: CalendarEvent[] = []) {
  return events.find((e) => e.country === 'USD' && /Federal Funds Rate|FOMC Statement/i.test(e.title) && e.t > Date.now() - 3600_000) ?? null;
}

/** Policy rate (step) & 2Y since 1990, recession months shaded */
function RateChart({ chart }: { chart: FedData['chart'] }) {
  const [range, setRange] = useState<'all' | '10y'>('all');
  const data = range === 'all' ? chart : chart.slice(-120);
  const W = 640, H = 170, P = { l: 26, r: 6, t: 8, b: 18 };
  const max = Math.ceil(Math.max(...data.map((d) => Math.max(d[1], d[2] ?? 0))));
  const x = (i: number) => P.l + (i / (data.length - 1)) * (W - P.l - P.r);
  const y = (v: number) => P.t + (1 - v / max) * (H - P.t - P.b);
  const step = data.map((d, i) => `${i ? `H${x(i).toFixed(1)}V` : `M${x(0)},`}${y(d[1]).toFixed(1)}`).join('');
  const two = data.map((d, i) => (d[2] == null ? '' : `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(d[2]).toFixed(1)}`)).join('');
  const years = data.map((d, i) => [d[0], i] as const).filter(([m]) => m.endsWith('-01') && +m.slice(0, 4) % (range === 'all' ? 5 : 2) === 0);
  const ticks = Array.from({ length: max + 1 }, (_, i) => i).filter((v) => v % (max > 6 ? 2 : 1) === 0);
  return (
    <div>
      <div className="mb-1 flex flex-wrap items-center justify-between gap-1">
        <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] text-slate-400">
          <span><span className="mr-1 inline-block h-0.5 w-3 bg-amber-300 align-middle" />Lãi suất Fed</span>
          <span><span className="mr-1 inline-block h-0.5 w-3 bg-sky-400 align-middle" />Lợi suất 2 năm</span>
          <span><span className="mr-1 inline-block h-2 w-3 bg-slate-500/40 align-middle" />Suy thoái</span>
        </div>
        <div className="flex gap-1">
          {(['all', '10y'] as const).map((r) => (
            <button key={r} onClick={() => setRange(r)} className={`rounded px-1.5 py-0.5 text-[10px] ${range === r ? 'bg-slate-700 text-slate-100' : 'text-slate-500'}`}>{r === 'all' ? 'Từ 1990' : '10 năm'}</button>
          ))}
        </div>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Lãi suất Fed và lợi suất 2 năm">
        {data.map((d, i) => d[3] ? <rect key={d[0]} x={x(i) - 0.5} y={P.t} width={(W - P.l - P.r) / data.length + 1} height={H - P.t - P.b} fill="#64748b" opacity=".25" /> : null)}
        {ticks.map((v) => (
          <g key={v}>
            <line x1={P.l} x2={W - P.r} y1={y(v)} y2={y(v)} stroke="#1e293b" />
            <text x={P.l - 4} y={y(v) + 3} textAnchor="end" fontSize="9" fill="#64748b">{v}%</text>
          </g>
        ))}
        {years.map(([m, i]) => <text key={m} x={x(i)} y={H - 4} textAnchor="middle" fontSize="9" fill="#64748b">{m.slice(0, 4)}</text>)}
        <path d={two} fill="none" stroke="#38bdf8" strokeWidth="1.2" opacity=".8" />
        <path d={step} fill="none" stroke="#fcd34d" strokeWidth="1.8" />
        <circle cx={x(data.length - 1)} cy={y(data.at(-1)![1])} r="3" fill="#fcd34d" />
      </svg>
    </div>
  );
}

export function FedCycle({ fed, events }: { fed: FedData | null; events?: CalendarEvent[] }) {
  const [showAll, setShowAll] = useState(false);
  const fomc = useMemo(() => nextFomc(events), [events]);
  if (!fed) {
    return (
      <section id="fed" className="glass scroll-mt-20 rounded-2xl p-4">
        <h2 className="text-sm font-bold text-slate-100">🏦 Chu kỳ lãi suất Fed</h2>
        <div className="skeleton mt-3 h-40 rounded-xl" />
      </section>
    );
  }
  const c = fed.current;
  const ph = FED_PHASES[c.phase];
  const stat = fed.stats.find((s) => s.phase === c.phase);
  const cuts = fed.cycles.filter((x) => x.dir < 0 && x.spx12 != null);
  const cutNoRec = cuts.filter((x) => !x.recession), cutRec = cuts.filter((x) => x.recession);
  const avg = (l: typeof cuts) => (l.length ? l.reduce((s, x) => s + (x.spx12 ?? 0), 0) / l.length : null);
  const range = c.rangeLow != null ? `${num(c.rangeLow, 2)}–${num(c.rate, 2)}%` : `${num(c.rate, 2)}%`;
  const sahmHot = (c.sahm ?? 0) >= 0.5;

  return (
    <section id="fed" className="glass scroll-mt-20 rounded-2xl p-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-slate-100">🏦 Chu kỳ lãi suất Fed <span className="ml-1 text-[11px] font-normal text-slate-500">tầm nhìn 6–24 tháng</span></h2>
          <p className="text-[11px] text-slate-500">Xác định từ chuỗi quyết định lãi suất thực tế của Fed (FRED) — không phải cảm tính.</p>
        </div>
        {fomc && (
          <span className="rounded-lg border border-amber-400/30 bg-amber-400/10 px-2 py-1 text-[11px] text-amber-200">
            Họp FOMC kế tiếp: <b className="num">{new Date(fomc.t).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })}</b>
          </span>
        )}
      </div>

      {/* cycle wheel */}
      <div className="mt-3 grid grid-cols-3 gap-1.5 sm:grid-cols-6">
        {PHASE_ORDER.map((p, i) => {
          const on = p === c.phase;
          const P = FED_PHASES[p];
          return (
            <div key={p} className={`relative rounded-xl border px-2 py-2 text-center transition ${on ? 'border-2' : 'border-slate-800 opacity-55'}`}
              style={on ? { borderColor: P.color, background: `${P.color}1a` } : undefined}>
              <div className="text-base leading-none">{P.emoji}</div>
              <div className={`mt-1 text-[11px] font-bold ${on ? 'text-slate-50' : 'text-slate-400'}`}>{i + 1}. {P.short}</div>
              {on && <div className="mt-0.5 text-[9px] font-bold uppercase tracking-wider" style={{ color: P.color }}>Đang ở đây</div>}
            </div>
          );
        })}
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2 [&>*]:min-w-0">
        <div className="rounded-xl border p-3" style={{ borderColor: `${ph.color}55`, background: `linear-gradient(135deg, ${ph.color}22, transparent)` }}>
          <div className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: ph.color }}>Fed hiện tại</div>
          <div className="text-lg font-extrabold text-slate-50">{ph.emoji} {ph.vi}</div>
          <div className="mt-2 grid grid-cols-2 gap-2 text-[11px]">
            <Fact k="Lãi suất mục tiêu" v={range} />
            <Fact k="Lần điều chỉnh gần nhất" v={`${c.lastMove ? signed(c.lastMove.bp, 0, 'bp') : '—'} · ${c.lastMove ? vnDate(c.lastMove.d) : ''}`} sub={`${num(c.monthsSinceLast, 1)} tháng trước`} />
            <Fact k="Chu kỳ hiện tại" v={`${c.moves} lần ${c.dir > 0 ? 'tăng' : 'giảm'} · ${signed(c.cycleBp, 0, 'bp')}`} sub={c.cycleStart ? `từ ${vnDate(c.cycleStart.d)} (${num(c.cycleMonths, 1)} tháng)` : ''} />
            <Fact k="Thị trường nghĩ gì (2Y − Fed)" v={signed(c.spread, 2, ' điểm %')} sub={c.market.vi} tone={c.market.id === 'HIKES' ? 'text-amber-300' : c.market.id === 'CUTS' ? 'text-sky-300' : 'text-slate-300'} />
          </div>
          <p className="mt-3 text-[12px] leading-relaxed text-slate-300">{ph.what}</p>
          <p className="mt-2 text-[12px] leading-relaxed text-slate-200"><b className="text-teal-300">Cổ phiếu thường làm gì:</b> {ph.stocks}</p>
          <p className="mt-2 text-[12px] leading-relaxed text-slate-300"><b className="text-amber-300">Theo dõi để biết pha sắp đổi:</b> {ph.watch}</p>
        </div>

        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-3">
            <Gauge k="Lạm phát CPI" v={`${num(c.cpi.v, 1)}%`} sub="mục tiêu Fed 2%" hot={c.cpi.v > 3} />
            <Gauge k="PCE lõi (Fed theo dõi)" v={`${num(c.corePce.v, 1)}%`} sub="mục tiêu 2%" hot={c.corePce.v > 2.75} />
            <Gauge k="Thất nghiệp" v={`${num(c.unrate.v, 1)}%`} sub={`12 tháng ${signed(c.unrate.chg12m, 1, ' điểm %')}`} hot={c.unrate.chg12m >= 0.5} />
            <Gauge k="Quy tắc Sahm" v={c.sahm == null ? '—' : num(c.sahm, 2)} sub={sahmHot ? '≥ 0,5 → tín hiệu suy thoái!' : 'ngưỡng suy thoái 0,5'} hot={sahmHot} />
            <Gauge k="Đường cong 10Y−2Y" v={signed(c.curve.v, 2, ' điểm %')} sub={c.curve.v < 0 ? 'đảo ngược' : c.curve.minLast24m < 0 ? 'vừa hết đảo ngược ⚠' : 'dốc dương'} hot={c.curve.v < 0 || c.curve.minLast24m < 0} />
            <Gauge k="Kinh tế Mỹ" v={c.inRecession ? 'Suy thoái' : 'Không suy thoái'} sub="theo NBER" hot={c.inRecession} />
          </div>

          {stat && (
            <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3 text-[12px] leading-relaxed text-slate-300">
              <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">Lịch sử từ 1985 ở pha "{ph.short}" ({stat.months} tháng)</div>
              S&P 500 sau <b>12 tháng</b>: trung bình <b className={pctC(stat.spx12?.avg)}>{signed(stat.spx12?.avg, 1)}</b>, tăng <b>{num((stat.spx12?.up ?? 0) * 100, 0)}%</b> số lần ·
              sau <b>24 tháng</b>: <b className={pctC(stat.spx24?.avg)}>{signed(stat.spx24?.avg, 1)}</b>.
              {stat.recession24 != null && <> Suy thoái xuất hiện trong 2 năm sau ở <b className={stat.recession24 >= 0.3 ? 'text-rose-300' : 'text-slate-200'}>{num(stat.recession24 * 100, 0)}%</b> trường hợp.</>}
            </div>
          )}

          {cuts.length > 0 && (
            <div className="rounded-xl border border-sky-500/20 bg-sky-500/5 p-3 text-[12px] leading-relaxed text-slate-300">
              <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-sky-300">Bài học quan trọng nhất</div>
              Khi Fed <b>bắt đầu giảm lãi suất mà không có suy thoái</b>, S&P 500 12 tháng sau trung bình <b className="text-emerald-400">{signed(avg(cutNoRec), 1)}</b> ({cutNoRec.length} lần).
              Khi giảm <b>vì suy thoái</b>: <b className={pctC(avg(cutRec))}>{signed(avg(cutRec), 1)}</b> ({cutRec.length} lần).
              → Điều quyết định không phải là Fed tăng hay giảm, mà là <b>thị trường lao động có gãy hay không</b>.
            </div>
          )}
        </div>
      </div>

      <div className="mt-4">
        <RateChart chart={fed.chart} />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2 [&>*]:min-w-0">
        <div>
          <div className="mb-1.5 text-xs font-bold text-slate-200">Mỗi pha, cổ phiếu & vàng làm gì sau đó? <span className="font-normal text-slate-500">(1985 → nay)</span></div>
          <div className="overflow-x-auto">
            <table className="w-full text-[11px]">
              <thead className="text-slate-500">
                <tr className="border-b border-slate-800 text-left">
                  <th className="py-1 font-medium">Pha</th><th className="text-right font-medium">S&P +12th</th><th className="text-right font-medium">S&P +24th</th>
                  <th className="text-right font-medium">Vàng +12th</th><th className="text-right font-medium">Suy thoái ≤2 năm</th>
                </tr>
              </thead>
              <tbody className="num">
                {fed.stats.map((s) => (
                  <tr key={s.phase} className={`border-b border-slate-800/60 ${s.phase === c.phase ? 'bg-teal-400/10' : ''}`}>
                    <td className="py-1.5 font-sans text-slate-200">{FED_PHASES[s.phase].emoji} {FED_PHASES[s.phase].short}</td>
                    <td className={`text-right ${pctC(s.spx12?.avg)}`}>{signed(s.spx12?.avg, 1)}<span className="text-slate-500"> · {num((s.spx12?.up ?? 0) * 100, 0)}%↑</span></td>
                    <td className={`text-right ${pctC(s.spx24?.avg)}`}>{signed(s.spx24?.avg, 1)}</td>
                    <td className={`text-right ${pctC(s.gold12?.avg)}`}>{signed(s.gold12?.avg, 1)}</td>
                    <td className={`text-right ${(s.recession24 ?? 0) >= 0.3 ? 'text-rose-300' : 'text-slate-300'}`}>{s.recession24 == null ? '—' : `${num(s.recession24 * 100, 0)}%`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-1.5 text-[10px] leading-relaxed text-slate-500">
            Mỗi tháng từ 1985 được xếp pha bằng đúng quy tắc hôm nay. Các tháng liền nhau chồng lấn nên số mẫu độc lập ít hơn con số hiển thị; S&P có xu hướng tăng dài hạn (~10%/năm) nên hãy so sánh giữa các pha. Vàng chỉ có dữ liệu từ 2000.
          </p>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between text-xs font-bold text-slate-200">
            <span>Các chu kỳ trước</span>
            <button onClick={() => setShowAll(!showAll)} className="text-[11px] font-normal text-teal-300">{showAll ? 'Thu gọn' : 'Xem tất cả'}</button>
          </div>
          <ul className="space-y-1">
            {[...fed.cycles].reverse().slice(0, showAll ? 99 : 6).map((x) => (
              <li key={x.start} className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-900/50 px-2.5 py-1.5 text-[11px]">
                <span className={`w-12 shrink-0 font-bold ${x.dir > 0 ? 'text-amber-300' : 'text-sky-300'}`}>{x.dir > 0 ? '▲ Tăng' : '▼ Giảm'}</span>
                <span className="num min-w-0 flex-1 truncate text-slate-300">{x.start.slice(0, 7).split('-').reverse().join('/')} → {x.end.slice(0, 7).split('-').reverse().join('/')} · {signed(x.bp, 0, 'bp')}</span>
                {x.recession && <span className="shrink-0 rounded bg-rose-500/15 px-1.5 py-0.5 text-[9px] font-bold text-rose-300">suy thoái</span>}
                <span className={`num shrink-0 text-right ${pctC(x.spx12)}`}>S&P 12th {x.spx12 == null ? '—' : signed(x.spx12, 0)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-1.5 text-[10px] text-slate-500">"S&P 12th" = S&P 500 thay đổi 12 tháng kể từ lần điều chỉnh đầu tiên của chu kỳ. "Suy thoái" = NBER ghi nhận suy thoái từ 3 tháng trước đến 18 tháng sau.</p>
        </div>
      </div>

      <p className="mt-3 text-[10px] text-slate-600">Nguồn: {fed.sources}. Tham khảo, không phải khuyến nghị đầu tư — quá khứ không đảm bảo tương lai.</p>
    </section>
  );
}

function Fact({ k, v, sub, tone = 'text-slate-50' }: { k: string; v: string; sub?: string; tone?: string }) {
  return (
    <div className="rounded-lg bg-slate-950/40 p-2">
      <div className="text-[10px] text-slate-500">{k}</div>
      <div className={`num text-[13px] font-bold ${tone}`}>{v}</div>
      {sub && <div className="text-[10px] leading-tight text-slate-400">{sub}</div>}
    </div>
  );
}

function Gauge({ k, v, sub, hot }: { k: string; v: string; sub: string; hot: boolean }) {
  return (
    <div className={`rounded-lg border p-2 ${hot ? 'border-amber-500/30 bg-amber-500/5' : 'border-slate-800 bg-slate-900/50'}`}>
      <div className="text-[10px] text-slate-500">{k}</div>
      <div className={`num text-[13px] font-bold ${hot ? 'text-amber-300' : 'text-slate-100'}`}>{v}</div>
      <div className="text-[10px] leading-tight text-slate-400">{sub}</div>
    </div>
  );
}

