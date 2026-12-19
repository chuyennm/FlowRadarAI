import { useMemo } from 'react';
import { HUGE_T, assessCot, assessFunds, isExpiry, usNet, T_PER_CONTRACT, type FundsData } from '../engine/goldFunds';
import { num, signed, tone } from '../utils/format';

const NAME: Record<string, [string, string]> = {
  GLD: ['SPDR Gold Trust (GLD)', 'Mỹ, quỹ vàng lớn nhất thế giới'],
  GLDM: ['SPDR Gold Mini (GLDM)', 'Mỹ, cùng nhà với GLD'],
  HUAAN: ['Huaan 518880', 'Trung Quốc, ước tính'],
};
const SHORT: Record<string, string> = { HUAAN: 'Huaan' };
const dm = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;
const t = (v: number | null, d = 1) => (v == null ? '—' : signed(Math.abs(v) < 0.05 ? 0 : v, d, ''));

export function GoldFunds({ data }: { data: FundsData }) {
  const f = useMemo(() => assessFunds(data), [data]);
  const c = useMemo(() => assessCot(data.cot), [data]);
  if (!f) return null;
  const ids = Object.keys(data.etf);
  const bars = f.days.slice(0, 20).reverse();
  const max = Math.max(...bars.map((x) => Math.abs(x.net)), 1);
  const con = f.consensus;
  const late = Date.now() - Date.parse(f.days[0].d) > 6 * 86400_000;

  return (
    <div id="gold-funds" className="mt-3 rounded-xl border border-slate-800 bg-slate-900/50 p-3">
      <div className="flex flex-wrap items-center justify-between gap-1">
        <h3 className="text-xs font-bold text-slate-100">🏦 Quỹ lớn mua hay bán vàng?</h3>
        <span className="num text-[11px] text-slate-400">
          7 phiên <b className={tone(f.sum7, 0.5)}>{t(f.sum7)} tấn</b> · 20 phiên <b className={tone(f.sum20, 0.5)}>{t(f.sum20)} tấn</b>
        </span>
      </div>

      <div className={`mt-2 rounded-lg border px-2.5 py-2 text-[12px] leading-relaxed ${!con ? 'border-slate-700 bg-slate-800/40 text-slate-300' : con.side === 'BUY' ? 'border-emerald-400/40 bg-emerald-400/10 text-emerald-100' : 'border-rose-500/40 bg-rose-500/10 text-rose-100'}`}>
        {con
          ? <><b>{con.funds.map((k) => SHORT[k] ?? k).join(', ')} cùng {con.side === 'BUY' ? 'mua' : 'bán'} {con.sessions} phiên liên tiếp.</b> Từ 2023 đến nay, lúc các quỹ đồng thuận thì giá thường đã chạy rồi; đừng đuổi theo.</>
          : 'Chưa có đồng thuận: cần ít nhất 2 quỹ cùng mua hoặc cùng bán từ 2 phiên liên tiếp.'}
        {f.big && <div className="mt-1">⚡ Phiên {dm(f.big.d)}: GLD và GLDM {usNet(f.big) > 0 ? 'mua' : 'bán'} ròng <b className="num">{num(Math.abs(usNet(f.big)), 1)} tấn</b>, thuộc 10% mạnh nhất một năm qua.
          {isExpiry(f.big.d) && <> Trùng <b>ngày đáo hạn quyền chọn</b> (thứ Sáu thứ ba của tháng): cứ 4 ngày như vậy thì có 1 ngày quỹ nhận vàng lớn, nên chưa chắc là dòng tiền mới.</>}
          {usNet(f.big) >= HUGE_T && ' Từ 2018 có 83 phiên mua từ 8 tấn: 20 phiên sau quỹ thường mua thêm (61/83 lần), nhưng giá chỉ tăng 48/83 lần.'}
        </div>}
      </div>
      {late && <div className="mt-2 text-[11px] text-amber-300">⚠ Dữ liệu quỹ đã cũ, mới nhất là {dm(f.days[0].d)}.</div>}

      <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2 [&>*]:min-w-0">
        <div>
          <div className="text-[11px] text-slate-400">7 phiên gần nhất (tấn)</div>
          <table className="num mt-1 w-full text-right text-[12px]">
            <thead className="text-[10px] text-slate-500">
              <tr><th className="py-1 text-left font-medium">Ngày</th>{ids.map((k) => <th key={k} className="font-medium">{SHORT[k] ?? k}</th>)}<th className="font-medium">Cộng</th></tr>
            </thead>
            <tbody>
              {f.days.slice(0, 7).map((x) => (
                <tr key={x.d} className="border-t border-slate-800">
                  <td className="py-1 text-left text-slate-300">{dm(x.d)}</td>
                  {ids.map((k) => <td key={k} className={x.by[k] == null ? 'text-slate-600' : tone(x.by[k], 0.05)}>{t(x.by[k])}</td>)}
                  <td className={`font-bold ${tone(x.net, 0.05)}`}>{t(x.net)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-1 text-[10px] text-slate-500">— là nghỉ lễ hoặc chưa công bố. Quỹ Mỹ công bố sau khi phiên New York đóng cửa, tức sáng hôm sau giờ Việt Nam.</div>
        </div>

        <div className="space-y-3">
          <div>
            <div className="text-[11px] text-slate-400">20 phiên, cộng các quỹ</div>
            <div className="mt-1 flex h-16 items-stretch gap-[2px]" role="img" aria-label="Biểu đồ mua bán ròng 20 phiên">
              {bars.map((x) => (
                <div key={x.d} title={`${dm(x.d)}: ${t(x.net)} tấn`} className="relative flex-1">
                  <div className="absolute inset-x-0 top-1/2 h-px bg-slate-700" />
                  <div className={`absolute inset-x-0 rounded-sm ${x.net >= 0 ? 'bottom-1/2 bg-emerald-400/80' : 'top-1/2 bg-rose-400/80'}`} style={{ height: `${(Math.abs(x.net) / max) * 50}%` }} />
                </div>
              ))}
            </div>
          </div>
          <ul className="space-y-1 text-[11px]">
            {ids.map((k) => (
              <li key={k} className="flex justify-between gap-2">
                <span className="text-slate-300">{NAME[k]?.[0] ?? k} <span className="text-slate-500">{NAME[k]?.[1]}</span></span>
                <span className="num shrink-0 text-slate-100">{num(data.etf[k].at(-1)?.[1], 0)} tấn</span>
              </li>
            ))}
          </ul>
          {c && (
            <div className="rounded-lg bg-slate-950/50 p-2 text-[11px] text-slate-300">
              <div>Quỹ đầu cơ trên COMEX (CFTC, {dm(c.d)}): <b className="num text-slate-50">{c.net >= 0 ? 'mua' : 'bán'} ròng {num(Math.abs(c.net), 0)} hợp đồng</b> <span className="num text-slate-500">≈ {num(Math.abs(c.net) * T_PER_CONTRACT, 0)} tấn</span></div>
              {c.chg != null && c.prevD && <div className="num mt-0.5">So với {dm(c.prevD)}: <b className={tone(c.chg)}>{signed(c.chg, 0, '')}</b> hợp đồng</div>}
              <div className="relative mt-2 h-1.5 rounded-full bg-slate-700"><div className="absolute -top-0.5 h-2.5 w-1 rounded bg-white" style={{ left: `calc(${c.pos * 100}% - 2px)` }} /></div>
              <div className="mt-1 flex justify-between text-[10px] text-slate-500"><span>thấp nhất 1 năm</span><span>{c.pos >= 0.9 ? 'rất đông bên mua, dễ bị xả' : c.pos <= 0.1 ? 'gần cạn bên mua' : ''}</span><span>cao nhất 1 năm</span></div>
            </div>
          )}
        </div>
      </div>
      <p className="mt-2 text-[10px] leading-relaxed text-slate-500">
        Kiểm chứng 10/2023–12/2026: khi ≥2 quỹ cùng mua ≥3 phiên (26 lần), vàng đã tăng trung bình 2,7% trong 5 phiên trước đó; 10 phiên sau tăng 1,4% so với 0,9% của ngày bất kỳ, chênh lệch còn trong mức ngẫu nhiên. Dùng để hiểu bối cảnh, không phải tín hiệu vào lệnh.
      </p>
    </div>
  );
}
