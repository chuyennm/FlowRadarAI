import type { Quote, Snapshot } from '../types';
import { Sparkline } from './Sparkline';
import { dateTime, num, signed } from '../utils/format';
import { assessForeign, finalRows } from '../engine/foreignFlow';

const ty = (v: number) => `${num(v / 1e9, 0)} tỷ`;
const trieu = (v: number) => `${num(v / 1e6, 1)} tr`;

/** Vietnam layer: USD/VND, SJC gold premium, foreign net flows on HOSE */
export function VietnamPanel({ snapshot, onNotify }: { snapshot: Snapshot; onNotify?: () => void }) {
  const vn = snapshot.vn;
  if (!vn) return null;
  const dxy: Quote | undefined = snapshot.quotes.DXY;
  const rows = vn.foreign?.rows ?? [];
  const sum = (n: number) => rows.slice(-n).reduce((s, r) => s + r.net, 0);
  const lastF = rows.at(-1);
  const maxAbs = Math.max(1, ...rows.map((r) => Math.abs(r.net)));
  const prem = snapshot.history?.SJCPREM?.map((p) => p[1]) ?? [];
  const usd = vn.usdvnd;
  // same rule as the push channel
  const flow = assessForeign(finalRows(rows, Date.now()));

  // one-line read that ties Vietnam back to the global regime
  const reads: string[] = [];
  if (dxy && usd) {
    if (dxy.change7d != null && dxy.change7d > 0.7 && (usd.change7d ?? 0) > 0.2) reads.push('DXY mạnh lên kéo USD/VND tăng → áp lực tỷ giá, NHNN có thể phải hút tiền về.');
    else if (dxy.change7d != null && dxy.change7d < -0.7) reads.push('DXY suy yếu → tỷ giá dễ thở hơn, thuận lợi cho dòng vốn ngoại quay lại.');
  }
  if (rows.length >= 5) reads.push(sum(5) < 0 ? `Khối ngoại bán ròng ${ty(-sum(5))} trong 5 phiên gần nhất.` : `Khối ngoại mua ròng ${ty(sum(5))} trong 5 phiên gần nhất.`);
  if (vn.premium) reads.push(vn.premium.pct > 10 ? `Vàng SJC đắt hơn thế giới ${num(vn.premium.pct, 1)}% — rủi ro khi chênh lệch thu hẹp.` : `Chênh SJC – thế giới ở mức ${num(vn.premium.pct, 1)}%.`);

  return (
    <section id="vietnam" className="glass scroll-mt-20 rounded-2xl p-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-slate-100">🇻🇳 Dòng tiền Việt Nam</h2>
          <p className="text-[11px] text-slate-500">Tỷ giá · vàng SJC so với thế giới · khối ngoại trên HOSE</p>
        </div>
      </div>
      {reads.length > 0 && (
        <ul className="mt-2 space-y-0.5 text-[12px] text-slate-300">
          {reads.map((r) => <li key={r}>• {r}</li>)}
        </ul>
      )}

      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 [&>*]:min-w-0">
        {/* USD/VND */}
        <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3">
          <div className="text-[11px] font-semibold text-slate-400">💵 USD/VND</div>
          {vn.vcb ? (
            <>
              <div className="num mt-1 text-xl font-bold text-slate-50">{num(vn.vcb.sell, 0)}</div>
              <div className="num text-[11px] text-slate-400">VCB bán ra · mua {num(vn.vcb.buy, 0)}</div>
            </>
          ) : <div className="mt-1 text-xs text-slate-500">Chưa có giá VCB</div>}
          {usd && (
            <div className="mt-2 flex items-end justify-between gap-2">
              <div className="num text-[10px] text-slate-400">
                Liên NH {num(usd.price, 0)}<br />
                7 ngày <span className={(usd.change7d ?? 0) > 0 ? 'text-rose-400' : 'text-emerald-400'}>{signed(usd.change7d, 2)}</span> · 30 ngày <span className={(usd.change30d ?? 0) > 0 ? 'text-rose-400' : 'text-emerald-400'}>{signed(usd.change30d, 2)}</span>
              </div>
              <Sparkline data={usd.spark} width={80} height={28} invert />
            </div>
          )}
        </div>

        {/* SJC */}
        <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3">
          <div className="text-[11px] font-semibold text-slate-400">🥇 Vàng miếng SJC <span className="font-normal text-slate-500">(triệu/lượng)</span></div>
          {vn.gold ? (
            <>
              <div className="num mt-1 text-xl font-bold text-amber-200">{trieu(vn.gold.sjc.sell)}</div>
              <div className="num text-[11px] text-slate-400">bán ra · mua {trieu(vn.gold.sjc.buy)} · chênh mua-bán {trieu(vn.gold.sjc.sell - vn.gold.sjc.buy)}</div>
              {vn.gold.ring && <div className="num mt-1.5 text-[11px] text-slate-400">Nhẫn 999.9: {trieu(vn.gold.ring.buy)} – {trieu(vn.gold.ring.sell)}</div>}
              <div className="mt-1 text-[10px] text-slate-600">{vn.gold.source} · {dateTime(vn.gold.at)}</div>
            </>
          ) : <div className="mt-1 text-xs text-slate-500">Chưa có giá</div>}
        </div>

        {/* premium */}
        <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3">
          <div className="text-[11px] font-semibold text-slate-400">⚖️ SJC so với vàng thế giới</div>
          {vn.premium ? (
            <>
              <div className={`num mt-1 text-xl font-bold ${vn.premium.pct > 10 ? 'text-rose-300' : vn.premium.pct > 4 ? 'text-amber-300' : 'text-emerald-300'}`}>{signed(vn.premium.pct, 1)}</div>
              <div className="num text-[11px] text-slate-400">đắt hơn {trieu(vn.premium.abs)}/lượng · thế giới quy đổi {trieu(vn.premium.world)}</div>
              {prem.length > 2 && <div className="mt-2"><Sparkline data={prem} width={120} height={26} invert /></div>}
              <p className="mt-1 text-[10px] leading-snug text-slate-500">Quy đổi XAU × tỷ giá VCB bán × 1,20565 (oz/lượng). Chênh cao = mua SJC đang trả thêm "phí khan hiếm".</p>
            </>
          ) : <div className="mt-1 text-xs text-slate-500">Chưa đủ dữ liệu</div>}
        </div>

        {/* foreign flows */}
        <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3">
          <div className="flex items-center justify-between gap-1 text-[11px] font-semibold text-slate-400">
            <span>🌏 Khối ngoại HOSE</span>
            {onNotify && <button onClick={onNotify} className="rounded px-1 text-[10px] font-normal text-teal-300 hover:bg-slate-800">🔔 Báo tôi</button>}
          </div>
          {flow && (flow.strong || flow.streak >= 5) && (
            <div className={`mt-1 inline-block rounded px-1.5 py-0.5 text-[10px] font-bold ${flow.side === 'BUY' ? 'bg-emerald-400/15 text-emerald-300' : 'bg-rose-500/15 text-rose-300'}`}>
              {flow.strong ? `${flow.side === 'BUY' ? 'MUA' : 'BÁN'} RÒNG MẠNH` : `${flow.side === 'BUY' ? 'Mua' : 'Bán'} ròng ${flow.streak} phiên liên tiếp`}
            </div>
          )}
          {lastF ? (
            <>
              <div className={`num mt-1 text-xl font-bold ${lastF.net >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>{lastF.net >= 0 ? '+' : '−'}{ty(Math.abs(lastF.net))}</div>
              <div className="num text-[11px] text-slate-400">phiên {lastF.d.split('-').reverse().slice(0, 2).join('/')} · 5 phiên <span className={sum(5) >= 0 ? 'text-emerald-400' : 'text-rose-400'}>{sum(5) >= 0 ? '+' : '−'}{ty(Math.abs(sum(5)))}</span> · 20 phiên <span className={sum(20) >= 0 ? 'text-emerald-400' : 'text-rose-400'}>{sum(20) >= 0 ? '+' : '−'}{ty(Math.abs(sum(20)))}</span></div>
              <div className="mt-2 flex h-10 items-center gap-px" aria-label="Mua/bán ròng 30 phiên">
                {rows.map((r) => (
                  <div key={r.d} className="flex h-full flex-1 flex-col justify-center" title={`${r.d}: ${r.net >= 0 ? '+' : '−'}${ty(Math.abs(r.net))}`}>
                    <div className="flex h-1/2 items-end"><div className="w-full rounded-t-sm bg-emerald-400/80" style={{ height: `${r.net > 0 ? (r.net / maxAbs) * 100 : 0}%` }} /></div>
                    <div className="flex h-1/2 items-start"><div className="w-full rounded-b-sm bg-rose-400/80" style={{ height: `${r.net < 0 ? (-r.net / maxAbs) * 100 : 0}%` }} /></div>
                  </div>
                ))}
              </div>
              <div className="mt-0.5 text-[10px] text-slate-600">30 phiên gần nhất · VNDirect</div>
            </>
          ) : <div className="mt-1 text-xs text-slate-500">Chưa có dữ liệu</div>}
        </div>
      </div>
    </section>
  );
}
