import { useState } from 'react';
import type { Horizon, RegimeResult } from '../types';
import { REGIMES, headline } from '../engine/regimeCopy';
import type { RegimePoint } from '../services/indexedDbCache';
import { hhmm, signed } from '../utils/format';

function Gauge({ value, color }: { value: number; color: string }) {
  const r = 26, c = 2 * Math.PI * r;
  return (
    <div className="relative h-16 w-16 shrink-0">
      <svg viewBox="0 0 64 64" className="h-16 w-16 -rotate-90">
        <circle cx="32" cy="32" r={r} fill="none" stroke="#1E293B" strokeWidth="6" />
        <circle cx="32" cy="32" r={r} fill="none" stroke={color} strokeWidth="6" strokeLinecap="round"
          strokeDasharray={`${(value / 100) * c} ${c}`} style={{ transition: 'stroke-dasharray .6s' }} />
      </svg>
      <div className="absolute inset-0 grid place-items-center">
        <div className="text-center leading-none">
          <div className="num text-base font-bold text-slate-100">{value}</div>
          <div className="text-[9px] uppercase tracking-wider text-slate-400">tin cậy</div>
        </div>
      </div>
    </div>
  );
}

export function RegimeBanner({
  r, horizon, setHorizon, timeline,
}: { r: RegimeResult; horizon: Horizon; setHorizon: (h: Horizon) => void; timeline: RegimePoint[] }) {
  const [open, setOpen] = useState(false);
  const c = REGIMES[r.regime];
  const top = r.scores.find((s) => s.id === r.regime)!;
  const others = r.scores.filter((s) => s.id !== r.regime);

  return (
    <section className="overflow-hidden rounded-2xl border" style={{ borderColor: `${c.color}55`, background: c.bg }}>
      <div className="p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-medium uppercase tracking-[0.18em] text-slate-400">Nhận định dòng tiền</span>
              <div className="flex rounded-lg border border-slate-700/70 bg-slate-950/40 p-0.5 text-[11px]">
                {(['1d', '7d'] as Horizon[]).map((h) => (
                  <button key={h} onClick={() => setHorizon(h)}
                    className={`rounded-md px-2 py-0.5 font-semibold transition ${horizon === h ? 'bg-slate-200 text-slate-900' : 'text-slate-400'}`}>
                    {h === '1d' ? '24H' : '7 ngày'}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-2xl sm:text-3xl" aria-hidden>{c.emoji}</span>
              <h1 className="text-2xl font-black tracking-tight sm:text-4xl" style={{ color: c.color }}>{c.title}</h1>
            </div>
            <div className="mt-0.5 text-sm font-semibold text-slate-200 sm:text-base">{c.vi}</div>
          </div>
          <Gauge value={r.confidence} color={c.color} />
        </div>

        <div className="mt-4 rounded-xl border border-white/5 bg-slate-950/40 p-3">
          <div className="flex items-center gap-2 text-[15px] font-bold text-slate-50">
            <span style={{ color: c.color }}>➜</span> {headline(r)}
          </div>
          <p className="mt-1.5 text-[13px] leading-relaxed text-slate-300">{c.verdict}</p>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
          <div className="rounded-xl bg-slate-950/35 p-2.5">
            <div className="text-slate-400">🏆 Mạnh nhất</div>
            <div className="mt-0.5 font-semibold text-slate-100">{r.leader.name} <span className="num text-emerald-400">{signed(r.leader.move)}</span></div>
          </div>
          <div className="rounded-xl bg-slate-950/35 p-2.5">
            <div className="text-slate-400">🥀 Yếu nhất</div>
            <div className="mt-0.5 font-semibold text-slate-100">{r.laggard.name} <span className="num text-rose-400">{signed(r.laggard.move)}</span></div>
          </div>
        </div>

        <button onClick={() => setOpen((o) => !o)} className="mt-3 flex w-full items-center justify-between text-xs font-semibold text-slate-300">
          <span>Vì sao? {top.checks.filter((x) => x.degree >= 0.6).length}/{top.checks.length} tín hiệu xác nhận · Playbook · Tác động VN</span>
          <span className={`transition ${open ? 'rotate-180' : ''}`}>▾</span>
        </button>

        {open && (
          <div className="mt-3 grid gap-3 fade-in md:grid-cols-3">
            <div className="rounded-xl bg-slate-950/40 p-3">
              <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Tín hiệu kích hoạt</div>
              <ul className="space-y-1.5">
                {top.checks.map((ch) => (
                  <li key={ch.label} className="flex items-center gap-2 text-xs">
                    <span className={`grid h-4 w-4 shrink-0 place-items-center rounded-full text-[10px] ${ch.degree >= 0.6 ? 'bg-emerald-500/20 text-emerald-400' : ch.degree > 0.2 ? 'bg-amber-500/20 text-amber-400' : 'bg-slate-700/50 text-slate-500'}`}>
                      {ch.degree >= 0.6 ? '✓' : ch.degree > 0.2 ? '~' : '✕'}
                    </span>
                    <span className="flex-1 text-slate-300">{ch.label}</span>
                    <span className="num text-slate-400">{ch.value}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-3 space-y-1">
                {others.map((s) => (
                  <div key={s.id} className="flex items-center gap-2 text-[11px] text-slate-400">
                    <span className="w-24 truncate">{REGIMES[s.id].title}</span>
                    <div className="h-1.5 flex-1 rounded-full bg-slate-800">
                      <div className="h-1.5 rounded-full" style={{ width: `${s.score}%`, background: REGIMES[s.id].color }} />
                    </div>
                    <span className="num w-7 text-right">{s.score}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="rounded-xl bg-slate-950/40 p-3">
              <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Playbook · {c.flow}</div>
              <ul className="space-y-1.5 text-xs text-slate-300">
                {c.playbook.map((p) => <li key={p} className="flex gap-2"><span style={{ color: c.color }}>▸</span>{p}</li>)}
              </ul>
            </div>
            <div className="rounded-xl bg-slate-950/40 p-3">
              <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">🇻🇳 Tác động Việt Nam</div>
              <p className="text-xs leading-relaxed text-slate-300">{c.vn}</p>
            </div>
          </div>
        )}

        {timeline.length > 1 && (
          <div className="mt-3">
            <div className="mb-1 text-[10px] uppercase tracking-wider text-slate-500">Lịch sử pha (14 ngày, trên máy bạn)</div>
            <div className="flex h-2 overflow-hidden rounded-full">
              {timeline.map((p, i) => {
                const end = timeline[i + 1]?.at ?? Date.now();
                return (
                  <div key={p.at} title={`${REGIMES[p.regime].title} · ${hhmm(p.at)}`}
                    style={{ flexGrow: Math.max(1, end - p.at), background: REGIMES[p.regime].color }} className="opacity-80" />
                );
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
