import type { RegimeResult } from '../types';
import { signed } from '../utils/format';

const ICON: Record<string, string> = { USD: '💵', UST: '🏛️', GOLD: '🥇', EQ: '📈', CRYPTO: '₿' };

export function CapitalFlow({ r }: { r: RegimeResult }) {
  const max = Math.max(1.5, ...r.flows.map((f) => Math.abs(f.z)));
  const sorted = [...r.flows].sort((a, b) => b.z - a.z);
  return (
    <section className="glass rounded-2xl p-4">
      <div className="mb-3 flex items-end justify-between">
        <div>
          <h2 className="text-sm font-bold text-slate-100">Dòng tiền đang chảy đi đâu?</h2>
          <p className="text-[11px] text-slate-500">Sức mạnh tương đối {r.horizon === '1d' ? '24H' : '7 ngày'} · chuẩn hóa theo biến động (σ)</p>
        </div>
        <div className="text-right">
          <div className="text-[10px] uppercase tracking-wider text-slate-500">Nam châm #1</div>
          <div className="text-sm font-bold text-teal-300">{ICON[r.magnet.id]} {r.magnet.label}</div>
        </div>
      </div>
      <div className="space-y-2">
        {sorted.map((f, i) => {
          const w = (Math.abs(f.z) / max) * 50;
          const pos = f.z >= 0;
          const intensity = Math.min(1, Math.abs(f.z) / 2);
          return (
            <div key={f.id} className={`flex items-center gap-2 rounded-xl p-1.5 ${i === 0 ? 'bg-teal-400/5 ring-1 ring-teal-400/30' : ''}`}>
              <div className="w-[112px] shrink-0 sm:w-40">
                <div className="truncate text-xs font-semibold text-slate-200">{ICON[f.id]} {f.label}</div>
                <div className="truncate text-[10px] text-slate-500">{f.sub}</div>
              </div>
              <div className="relative h-6 flex-1 rounded-md bg-slate-900/80">
                <div className="absolute inset-y-0 left-1/2 w-px bg-slate-600" />
                <div
                  className="absolute inset-y-0.5 rounded"
                  style={{
                    left: pos ? '50%' : `${50 - w}%`,
                    width: `${w}%`,
                    background: pos ? `rgba(52,211,153,${0.35 + intensity * 0.6})` : `rgba(251,113,133,${0.35 + intensity * 0.6})`,
                    transition: 'all .5s',
                  }}
                />
                {i === 0 && pos && <span className="absolute top-1/2 -translate-y-1/2 text-[11px]" style={{ left: `calc(${50 + w}% + 4px)` }}>🧲</span>}
              </div>
              <div className="w-[68px] shrink-0 text-right">
                <div className={`num text-xs font-semibold ${f.move >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>{signed(f.move)}</div>
                <div className="num text-[10px] text-slate-500">{f.z >= 0 ? '+' : ''}{f.z.toFixed(1)}σ</div>
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex justify-between px-1 text-[10px] text-slate-500">
        <span>◀ Tiền rút ra</span><span>Tiền đổ vào ▶</span>
      </div>
    </section>
  );
}
