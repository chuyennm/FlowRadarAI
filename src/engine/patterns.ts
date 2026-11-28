/**
 * Cross-asset pattern library. Each pattern is a plain rule evaluated on live data, so the
 * UI can teach the pattern *and* say whether it is showing up right now.
 */
import type { Quote } from '../types';

type Quotes = Record<string, Quote | undefined>;

export interface PatternResult { active: boolean; detail: string }
export interface Pattern {
  id: string;
  emoji: string;
  name: string;
  tag: 'Cảnh báo' | 'Cơ hội' | 'Bối cảnh';
  recipe: string;
  meaning: string;
  action: string;
  check: (q: Quotes) => PatternResult;
}

const pct = (q?: Quote) => q?.changePct ?? 0;
const bp = (q?: Quote) => (q?.changePct ?? 0) * 100;
const s = (x: number, d = 2, u = '%') => `${x >= 0 ? '+' : ''}${x.toFixed(d)}${u}`;
const vixChg = (q: Quotes) => (q.VIX ? q.VIX.price - q.VIX.prevClose : 0);

export const PATTERNS: Pattern[] = [
  {
    id: 'vix-spike', emoji: '😱', name: 'VIX bùng nổ (Fear spike)', tag: 'Cảnh báo',
    recipe: 'VIX > 24 và tăng mạnh trong phiên (≥ +3 điểm hoặc ≥ +15%)',
    meaning: 'Quỹ phòng hộ & quỹ nhắm mục tiêu biến động buộc phải giảm đòn bẩy, bán cổ phiếu hàng loạt. Thường đi kèm USD mạnh lên.',
    action: 'Không bắt dao rơi. Đỉnh VIX (VIX bắt đầu hạ khi giá còn giảm) mới hay trùng vùng đáy ngắn hạn.',
    check: (q) => {
      const v = q.VIX?.price ?? 0, c = vixChg(q);
      return { active: v > 24 && (c >= 3 || pct(q.VIX) >= 15), detail: `VIX ${v.toFixed(1)} (${s(c, 1, 'đ')})` };
    },
  },
  {
    id: 'vix-calm', emoji: '😴', name: 'VIX quá thấp (Tự mãn)', tag: 'Bối cảnh',
    recipe: 'VIX < 14',
    meaning: 'Thị trường chủ quan, ít ai mua bảo hiểm. Xu hướng tăng thường vẫn tiếp diễn nhưng rất dễ bị cú sốc bất ngờ.',
    action: 'Thuận xu hướng nhưng giữ kỷ luật cắt lỗ; chi phí phòng hộ lúc này rẻ nhất.',
    check: (q) => ({ active: (q.VIX?.price ?? 99) < 14, detail: `VIX ${(q.VIX?.price ?? 0).toFixed(1)}` }),
  },
  {
    id: 'vix-divergence', emoji: '⚠️', name: 'Phân kỳ VIX – S&P 500', tag: 'Cảnh báo',
    recipe: 'S&P 500 tăng nhưng VIX cũng tăng (≥ +5%)',
    meaning: 'Giá lên nhưng dòng tiền lớn vẫn âm thầm mua bảo hiểm giảm giá — sức tăng không được tin tưởng.',
    action: 'Thận trọng với đà tăng; theo dõi phiên kế tiếp có xác nhận hay không.',
    check: (q) => ({ active: pct(q.SPX) > 0.2 && pct(q.VIX) >= 5, detail: `S&P ${s(pct(q.SPX))} · VIX ${s(pct(q.VIX))}` }),
  },
  {
    id: 'dash-for-cash', emoji: '💵', name: 'Bán mọi thứ lấy USD (Dash for cash)', tag: 'Cảnh báo',
    recipe: 'DXY ↑ trong khi Vàng ↓ và BTC ↓ cùng lúc',
    meaning: 'Ngay cả tài sản trú ẩn cũng bị bán để lấy tiền mặt — dấu hiệu thiếu thanh khoản USD, margin call chéo.',
    action: 'Tiền mặt là Vua. Chờ DXY suy yếu trở lại trước khi giải ngân.',
    check: (q) => ({ active: pct(q.DXY) > 0.2 && pct(q.XAU) < -0.4 && pct(q.BTC) < -1.5, detail: `DXY ${s(pct(q.DXY))} · Vàng ${s(pct(q.XAU))} · BTC ${s(pct(q.BTC))}` }),
  },
  {
    id: 'double-haven', emoji: '🛡️', name: 'Trú ẩn kép USD + Vàng', tag: 'Bối cảnh',
    recipe: 'DXY ↑ và Vàng ↑ cùng lúc',
    meaning: 'Hai tài sản thường ngược chiều lại cùng tăng → nỗi sợ thật sự (địa chính trị, khủng hoảng), không đơn thuần chuyện lãi suất.',
    action: 'Giảm tài sản rủi ro, ưu tiên phòng thủ.',
    check: (q) => ({ active: pct(q.DXY) > 0.2 && pct(q.XAU) > 0.5, detail: `DXY ${s(pct(q.DXY))} · Vàng ${s(pct(q.XAU))}` }),
  },
  {
    id: 'carry-unwind', emoji: '🇯🇵', name: 'Rã Carry-trade Yên Nhật', tag: 'Cảnh báo',
    recipe: 'USD/JPY giảm ≥ 1% (Yên mạnh lên) và Nikkei giảm',
    meaning: 'Nhà đầu tư vay Yên giá rẻ để mua tài sản khắp thế giới buộc phải đóng vị thế → bán tháo đồng loạt (như tháng 8/2024).',
    action: 'Đề phòng hiệu ứng domino sang cổ phiếu công nghệ & crypto.',
    check: (q) => ({ active: pct(q.USDJPY) <= -1 && pct(q.N225) < 0, detail: `USD/JPY ${s(pct(q.USDJPY))} · Nikkei ${s(pct(q.N225))}` }),
  },
  {
    id: 'yield-squeeze', emoji: '📉', name: 'Lợi suất bóp định giá công nghệ', tag: 'Cảnh báo',
    recipe: 'US10Y tăng ≥ 7bp và Nasdaq giảm',
    meaning: 'Chi phí vốn tăng làm giảm giá trị hiện tại của lợi nhuận tương lai → cổ phiếu tăng trưởng bị bán.',
    action: 'Tránh cổ phiếu định giá cao; theo dõi lợi suất có vượt đỉnh gần nhất không.',
    check: (q) => ({ active: bp(q.US10Y) >= 7 && pct(q.NDX) < 0, detail: `US10Y ${s(bp(q.US10Y), 1, 'bp')} · Nasdaq ${s(pct(q.NDX))}` }),
  },
  {
    id: 'inverted', emoji: '🔀', name: 'Đường cong lợi suất đảo ngược', tag: 'Bối cảnh',
    recipe: 'Lợi suất 10 năm < lợi suất 2 năm',
    meaning: 'Thị trường dự báo Fed sẽ phải hạ lãi suất vì kinh tế yếu đi — từng báo trước hầu hết các cuộc suy thoái Mỹ (độ trễ 6–24 tháng).',
    action: 'Thời điểm đường cong "dốc lại" sau đảo ngược thường nguy hiểm hơn chính lúc đảo ngược.',
    check: (q) => {
      const sp = ((q.US10Y?.price ?? 0) - (q.US02Y?.price ?? 0)) * 100;
      return { active: !!q.US10Y && !!q.US02Y && sp < 0, detail: `10Y−2Y ${s(sp, 0, 'bp')}` };
    },
  },
  {
    id: 'stable-flight', emoji: '🪙', name: 'Crypto rút về Stablecoin', tag: 'Cảnh báo',
    recipe: 'USDT.D tăng ≥ 2% và BTC giảm',
    meaning: 'Nhà đầu tư crypto bán coin nhưng giữ tiền trong hệ (USDT) — đứng ngoài chờ, chưa rời hẳn thị trường.',
    action: 'USDT.D quay đầu giảm là tín hiệu tiền quay lại mua coin.',
    check: (q) => ({ active: pct(q.USDTD) >= 2 && pct(q.BTC) < 0, detail: `USDT.D ${s(pct(q.USDTD))} · BTC ${s(pct(q.BTC))}` }),
  },
  {
    id: 'energy-shock', emoji: '🛢️', name: 'Cú sốc năng lượng', tag: 'Cảnh báo',
    recipe: 'Dầu Brent tăng ≥ 3% trong phiên',
    meaning: 'Đẩy kỳ vọng lạm phát, ngân hàng trung ương khó nới lỏng; nước nhập khẩu dầu (như Việt Nam) chịu áp lực tỷ giá & CPI.',
    action: 'Ưu tiên cổ phiếu dầu khí; thận trọng hàng không, vận tải.',
    check: (q) => ({ active: pct(q.BRENT) >= 3, detail: `Brent ${s(pct(q.BRENT))}` }),
  },
  {
    id: 'em-inflow', emoji: '🌏', name: 'Dòng vốn chảy về thị trường mới nổi', tag: 'Cơ hội',
    recipe: 'DXY giảm và Bovespa, Hang Seng, VN-Index cùng tăng',
    meaning: 'USD yếu giúp giảm áp lực nợ USD & tỷ giá ở EM, khối ngoại quay lại mua ròng.',
    action: 'Tích cực cho VN-Index, đặc biệt nhóm chứng khoán & ngân hàng.',
    check: (q) => ({
      active: pct(q.DXY) < -0.2 && pct(q.BVSP) > 0 && pct(q.HSI) > 0 && pct(q.VNI) > 0,
      detail: `DXY ${s(pct(q.DXY))} · VNI ${s(pct(q.VNI))} · HSI ${s(pct(q.HSI))}`,
    }),
  },
  {
    id: 'goldilocks', emoji: '🚀', name: 'Goldilocks – Tiền rẻ, rủi ro lên ngôi', tag: 'Cơ hội',
    recipe: 'DXY ↓, US10Y ↓, VIX ↓ và Nasdaq ↑',
    meaning: 'Điều kiện tài chính nới lỏng: tiền rẻ hơn, nỗi sợ giảm — môi trường lý tưởng cho cổ phiếu tăng trưởng & crypto.',
    action: 'Thuận xu hướng, nâng dần điểm chốt lời.',
    check: (q) => ({
      active: pct(q.DXY) < -0.1 && bp(q.US10Y) < 0 && vixChg(q) < 0 && pct(q.NDX) > 0.5,
      detail: `DXY ${s(pct(q.DXY))} · US10Y ${s(bp(q.US10Y), 1, 'bp')} · Nasdaq ${s(pct(q.NDX))}`,
    }),
  },
];

export function evaluatePatterns(q: Quotes) {
  return PATTERNS.map((p) => ({ ...p, result: p.check(q) }));
}
