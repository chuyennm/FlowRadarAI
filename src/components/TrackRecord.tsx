import { useMemo, useState } from 'react';
import { REGIMES } from '../engine/regimeCopy';
import { computeTrackRecord, episodes, EXPECT, type History } from '../engine/trackRecord';
import { num, signed } from '../utils/format';

const LABEL: Record<string, string> = { SPX: 'S&P', NDX: 'Nasdaq', VNI: 'VNI', XAU: 'Vàng', BTC: 'BTC', DXY: 'DXY', BRENT: 'Dầu', US10Y: '10Y' };
const SHOW = ['SPX', 'VNI', 'XAU', 'BTC', 'DXY', 'BRENT'];
const H = [1, 5, 20] as const;

export function TrackRecord({ history }: { history: History | null }) {
  const [h, setH] = useState<(typeof H)[number]>(5);
  const tr = useMemo(() => (history ? computeTrackRecord(history, h) : null), [history, h]);
  const strip = useMemo(() => (history ? history.rows.slice(-120) : []), [history]);
  const eps = useMemo(() => (history ? episodes(history.rows) : []), [history]);

  if (!history || !tr) {
    return (
      <section id="track" className="glass scroll-mt-20 rounded-2xl p-4">
        <h2 className="text-sm font-bold text-slate-100">📊 Kiểm chứng engine</h2>
        <div className="skeleton mt-3 h-32 rounded-xl" />
      </section>
    );
  }
  const winners = tr.stats.filter((s) => s.significant && s.hit! > s.base!);
  const avgLen = eps.length ? history.rows.length / eps.length : 0;

  return (
    <section id="track" className="glass scroll-mt-20 rounded-2xl p-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-slate-100">📊 Kiểm chứng engine <span className="ml-1 text-[11px] font-normal text-slate-500">sau khi báo pha, thị trường thực sự đi đâu?</span></h2>
          <p className="text-[11px] text-slate-500">
            {tr.from && tr.to ? `${tr.from.split('-').reverse().join('/')} → ${tr.to.split('-').reverse().join('/')}` : ''} · {history.rows.length} phiên
            ({history.rows.length - tr.liveDays} dựng lại từ giá đóng cửa, {tr.liveDays} ghi trực tiếp)
          </p>
        </div>
        <div className="flex gap-1">
          {H.map((x) => (
            <button key={x} onClick={() => setH(x)} className={`rounded-lg border px-2 py-1 text-[11px] font-semibold ${h === x ? 'border-teal-400/50 bg-teal-400/10 text-teal-200' : 'border-slate-700 text-slate-400'}`}>
              {x} phiên sau
            </button>
          ))}
        </div>
      </div>

      <div className={`mt-3 rounded-xl border p-3 text-[12px] leading-relaxed ${!winners.length ? 'border-amber-500/30 bg-amber-500/5 text-amber-100/90' : 'border-teal-400/30 bg-teal-400/5 text-teal-100/90'}`}>
        {!winners.length ? (
          <><b>Kết luận trung thực:</b> với tầm {h} phiên, không pha nào đoán đúng hướng tốt hơn nền vượt quá sai số thống kê (± ở cột "Đúng hướng").
            Engine <b>mô tả</b> chính xác dòng tiền đang chạy về đâu <b>hôm nay</b>, nhưng <b>không phải công cụ dự báo giá</b>. Pha đổi trung bình sau {num(avgLen, 1)} phiên.
            Để định vị dài hạn (6–24 tháng), hãy dựa vào <a href="#fed" className="underline">chu kỳ lãi suất Fed</a>.</>
        ) : (
          <><b>Có tín hiệu:</b> {winners.map((w) => REGIMES[w.id].title).join(', ')} đúng hướng tốt hơn nền vượt sai số thống kê với tầm {h} phiên. Mẫu còn nhỏ — vẫn cần thận trọng.</>
        )}
      </div>

      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[560px] text-[11px]">
          <thead className="text-slate-500">
            <tr className="border-b border-slate-800 text-left">
              <th className="py-1 font-medium">Pha engine báo</th>
              <th className="text-right font-medium">Số phiên</th>
              <th className="text-right font-medium" title="Tỷ lệ tài sản đi đúng hướng câu chuyện của pha">Đúng hướng</th>
              <th className="text-right font-medium" title="Cùng cược đó nhưng đặt vào mọi phiên">Nền</th>
              {SHOW.map((a) => <th key={a} className="text-right font-medium">{LABEL[a]}</th>)}
            </tr>
          </thead>
          <tbody className="num">
            {tr.stats.map((s) => {
              const R = REGIMES[s.id];
              const edge = s.hit != null && s.base != null ? (s.hit - s.base) * 100 : null;
              return (
                <tr key={s.id} className="border-b border-slate-800/60">
                  <td className="py-1.5 font-sans font-semibold" style={{ color: R.color }}>{R.emoji} {R.title}</td>
                  <td className="text-right text-slate-300">{s.days}</td>
                  <td className={`text-right font-bold ${edge == null ? 'text-slate-500' : s.significant ? (edge > 0 ? 'text-emerald-400' : 'text-rose-400') : 'text-slate-200'}`}>
                    {s.hit == null ? '—' : `${num(s.hit * 100, 0)}%`}{s.margin != null && <span className="font-normal text-slate-500"> ±{num(s.margin * 100, 0)}</span>}
                  </td>
                  <td className="text-right text-slate-500">{s.base == null ? '—' : `${num(s.base * 100, 0)}%`}</td>
                  {SHOW.map((a) => {
                    const st = s.assets[a];
                    const exp = EXPECT[s.id][a];
                    const v = st?.n ? st.avg : null;
                    const unit = a === 'US10Y' ? 'bp' : '%';
                    return (
                      <td key={a} className={`text-right ${v == null ? 'text-slate-600' : v > 0 ? 'text-emerald-400' : 'text-rose-400'} ${exp ? 'font-bold underline decoration-dotted underline-offset-2' : ''}`}
                        title={exp ? `Câu chuyện của pha kỳ vọng ${LABEL[a]} ${exp > 0 ? 'tăng' : 'giảm'}` : undefined}>
                        {v == null ? '—' : signed(v, h === 1 ? 2 : 1, unit)}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
            <tr className="text-slate-400">
              <td className="py-1.5 font-sans">Mọi phiên (nền)</td><td className="text-right">{history.rows.length}</td><td /><td />
              {SHOW.map((a) => <td key={a} className="text-right">{signed(tr.all[a]?.avg, h === 1 ? 2 : 1)}</td>)}
            </tr>
          </tbody>
        </table>
      </div>
      <p className="mt-1.5 text-[10px] leading-relaxed text-slate-500">
        Mỗi ô = thay đổi trung bình của tài sản {h} phiên SAU ngày engine báo pha đó. Ô gạch chân = tài sản mà câu chuyện của pha dự kiến tăng/giảm; "Đúng hướng" tính trên các ô này, "±" là sai số 2σ (các cửa sổ chồng lấn nên mẫu độc lập ≈ số phiên ÷ {h}).
        Các phiên "dựng lại" dùng chính engine hiện tại chạy trên giá đóng cửa, nên không có dữ liệu tương lai lọt vào.
      </p>

      <div className="mt-3">
        <div className="mb-1 text-[11px] font-semibold text-slate-400">120 phiên gần nhất</div>
        <div className="flex h-5 overflow-hidden rounded-md">
          {strip.map((r) => <div key={r[0]} className="flex-1" style={{ background: REGIMES[r[1]].color, opacity: r[4] === 'l' ? 1 : 0.75 }} title={`${r[0]} · ${REGIMES[r[1]].title} ${r[2]}%`} />)}
        </div>
        <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] text-slate-500">
          {Object.values(REGIMES).map((R) => <span key={R.title}><span className="mr-1 inline-block h-2 w-2 rounded-sm align-middle" style={{ background: R.color }} />{R.title}</span>)}
        </div>
      </div>
    </section>
  );
}
