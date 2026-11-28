/**
 * Fed rate-cycle phase — deterministic, data-driven (FRED target-rate series since 1982).
 *
 * The cycle is read from the *actual* sequence of target changes:
 *   direction of the last move · months since the cycle's first move · months since the last move
 * plus the market's view: US 2Y yield vs. the policy rate (2Y prices the next ~2 years of Fed moves).
 */

export type FedPhaseId = 'TROUGH' | 'HIKE_EARLY' | 'HIKE_LATE' | 'PEAK' | 'CUT_EARLY' | 'CUT_LATE';

/** Order on the cycle wheel */
export const PHASE_ORDER: FedPhaseId[] = ['TROUGH', 'HIKE_EARLY', 'HIKE_LATE', 'PEAK', 'CUT_EARLY', 'CUT_LATE'];

export interface FedPhaseCopy {
  vi: string;
  short: string;
  emoji: string;
  color: string;
  what: string;
  stocks: string;
  watch: string;
}

export const FED_PHASES: Record<FedPhaseId, FedPhaseCopy> = {
  TROUGH: {
    vi: 'Đáy lãi suất · Fed giữ nguyên sau chuỗi giảm', short: 'Đáy', emoji: '🌱', color: '#2DD4BF',
    what: 'Fed đã ngừng giảm và giữ lãi suất thấp. Tiền rẻ, doanh nghiệp vay dễ, nền kinh tế đang hồi phục.',
    stocks: 'Thường là giai đoạn thuận lợi nhất cho cổ phiếu — định giá được nâng đỡ bởi lãi suất thấp và lợi nhuận hồi phục.',
    watch: 'Lạm phát bắt đầu nóng lại, lợi suất 2 năm vượt lên trên lãi suất Fed → báo hiệu chu kỳ tăng sắp tới.',
  },
  HIKE_EARLY: {
    vi: 'Đầu chu kỳ tăng lãi suất', short: 'Đầu tăng', emoji: '📈', color: '#FBBF24',
    what: 'Fed vừa bắt đầu tăng vì kinh tế mạnh hoặc lạm phát nhích lên. Thị trường thường còn chờ thêm các lần tăng nữa.',
    stocks: 'Cổ phiếu hay rung lắc khi lần tăng đầu tiên diễn ra, nhưng lịch sử cho thấy thường VẪN TĂNG 12 tháng sau vì lợi nhuận doanh nghiệp còn tốt. Nhóm ngân hàng, hàng hóa hưởng lợi; cổ phiếu tăng trưởng định giá cao chịu áp lực.',
    watch: 'Tốc độ tăng (25bp hay 50–75bp mỗi lần) và lạm phát lõi. Tăng nhanh, mạnh hơn dự kiến mới là rủi ro lớn.',
  },
  HIKE_LATE: {
    vi: 'Cuối chu kỳ tăng lãi suất', short: 'Cuối tăng', emoji: '🔺', color: '#FB923C',
    what: 'Fed đã tăng nhiều lần, lãi suất ở mức gây "thắt chặt". Đường cong lợi suất thường phẳng hoặc đảo ngược.',
    stocks: 'Rủi ro tăng dần: lãi vay cao bắt đầu bóp lợi nhuận và tiêu dùng. Nên giảm dần đòn bẩy, ưu tiên chất lượng & cổ tức.',
    watch: 'Lợi suất 2 năm rơi xuống DƯỚI lãi suất Fed = thị trường tin Fed sắp dừng. Đường cong đảo ngược là cảnh báo suy thoái sớm.',
  },
  PEAK: {
    vi: 'Đỉnh lãi suất · Fed tạm dừng sau chuỗi tăng', short: 'Đỉnh', emoji: '⛰️', color: '#F87171',
    what: 'Fed ngừng tăng và giữ lãi suất cao để chờ lạm phát hạ. Giai đoạn "cao hơn, lâu hơn".',
    stocks: 'Thường có nhịp tăng khi thị trường đoán Fed sắp giảm — nhưng đây cũng là vùng mà suy thoái hay xuất hiện trong 12–24 tháng sau. Quyết định nằm ở dữ liệu việc làm.',
    watch: 'Thất nghiệp tăng (quy tắc Sahm ≥ 0,5) & đường cong hết đảo ngược nhanh → rủi ro suy thoái. Lạm phát hạ êm + việc làm ổn = hạ cánh mềm.',
  },
  CUT_EARLY: {
    vi: 'Bắt đầu chu kỳ giảm lãi suất', short: 'Đầu giảm', emoji: '📉', color: '#38BDF8',
    what: 'Fed bắt đầu giảm. Câu hỏi then chốt: giảm "phòng ngừa" khi kinh tế vẫn ổn, hay giảm "cứu hỏa" vì suy thoái?',
    stocks: 'Giảm phòng ngừa (1995, 1998, 2019, 2024) → cổ phiếu thường tăng mạnh. Giảm vì suy thoái (2001, 2007) → cổ phiếu vẫn giảm sâu thêm 1–2 năm dù Fed hạ lãi suất. Vàng thường hưởng lợi cả hai trường hợp.',
    watch: 'Thất nghiệp & lợi nhuận doanh nghiệp. Giảm 50bp bất ngờ hoặc họp khẩn = tín hiệu Fed thấy rủi ro lớn.',
  },
  CUT_LATE: {
    vi: 'Giữa – cuối chu kỳ giảm lãi suất', short: 'Đang giảm', emoji: '⬇️', color: '#818CF8',
    what: 'Fed đã giảm nhiều lần, chính sách chuyển sang hỗ trợ tăng trưởng. Thanh khoản dần dồi dào trở lại.',
    stocks: 'Nếu suy thoái đã qua, đây là lúc cổ phiếu hình thành đáy và bước vào chu kỳ tăng mới (2003, 2009, 2020). Thị trường mới nổi như VN thường hưởng lợi khi USD yếu đi.',
    watch: 'Lợi nhuận doanh nghiệp tạo đáy, đường cong dốc lên trở lại, khối ngoại quay lại mua ròng ở thị trường mới nổi.',
  },
};

export interface TargetPoint { d: string; rate: number } // change points only (yyyy-mm-dd, upper bound %)

export interface CycleState {
  phase: FedPhaseId;
  dir: 1 | -1 | 0;
  rate: number;
  lastMove: { d: string; bp: number } | null;
  cycleStart: { d: string; rate: number } | null;
  moves: number;
  cycleBp: number;
  monthsSinceLast: number;
  cycleMonths: number;
}

const months = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / (30.44 * 86400_000);

/** Classify the policy cycle at date `d` from the target-rate change points */
export function classifyCycle(points: TargetPoint[], d: string): CycleState | null {
  const pts = points.filter((p) => p.d <= d);
  if (pts.length < 2) return null;
  const moves = [];
  for (let i = 1; i < pts.length; i++) {
    const bp = Math.round((pts[i].rate - pts[i - 1].rate) * 100);
    if (bp) moves.push({ d: pts[i].d, bp, from: pts[i - 1].rate });
  }
  const rate = pts.at(-1)!.rate;
  const last = moves.at(-1);
  if (!last) return null;
  const dir = Math.sign(last.bp) as 1 | -1;
  let k = moves.length - 1;
  while (k > 0 && Math.sign(moves[k - 1].bp) === dir) k--;
  const start = moves[k];
  const cyc = moves.slice(k);
  const sinceLast = months(last.d, d);
  const age = months(start.d, d);

  let phase: FedPhaseId;
  if (dir > 0) phase = sinceLast > 4 ? 'PEAK' : age <= 9 && cyc.length <= 4 ? 'HIKE_EARLY' : 'HIKE_LATE';
  else phase = sinceLast > 6 ? 'TROUGH' : age <= 6 ? 'CUT_EARLY' : 'CUT_LATE';

  return {
    phase, dir, rate,
    lastMove: { d: last.d, bp: last.bp },
    cycleStart: { d: start.d, rate: start.from },
    moves: cyc.length,
    cycleBp: cyc.reduce((s, m) => s + m.bp, 0),
    monthsSinceLast: Math.round(sinceLast * 10) / 10,
    cycleMonths: Math.round(age * 10) / 10,
  };
}

/** Market pricing: 2Y yield minus policy rate (midpoint of the target range) */
export function marketView(spreadPp: number) {
  if (spreadPp > 0.25) return { id: 'HIKES' as const, vi: 'Thị trường kỳ vọng Fed còn TĂNG thêm', tone: 'amber' };
  if (spreadPp < -0.25) return { id: 'CUTS' as const, vi: 'Thị trường đặt cược Fed sẽ GIẢM lãi suất', tone: 'sky' };
  return { id: 'HOLD' as const, vi: 'Thị trường kỳ vọng Fed đứng yên', tone: 'slate' };
}

/** Sahm rule: 3-month avg unemployment minus its minimum over the prior 12 months (pp) */
export function sahm(unrate: number[]): number | null {
  if (unrate.length < 15) return null;
  const avg3 = unrate.map((_, i) => (i < 2 ? NaN : (unrate[i] + unrate[i - 1] + unrate[i - 2]) / 3));
  const n = avg3.length - 1;
  const prior = avg3.slice(Math.max(2, n - 12), n).filter(Number.isFinite);
  return Math.round((avg3[n] - Math.min(...prior)) * 100) / 100;
}
