import type { RegimeId, RegimeResult } from '../types';

export interface RegimeCopy {
  title: string;
  vi: string;
  emoji: string;
  color: string; // css var-friendly hex
  bg: string;
  verdict: string;
  flow: string;
  playbook: string[];
  vn: string;
}

export const REGIMES: Record<RegimeId, RegimeCopy> = {
  CASH_IS_KING: {
    title: 'CASH IS KING',
    vi: 'Cú sốc thanh khoản · Tiền mặt là Vua',
    emoji: '👑',
    color: '#F87171',
    bg: 'linear-gradient(135deg, rgba(127,29,29,.55), rgba(17,24,39,.6))',
    verdict:
      'USD và lợi suất cùng tăng trong khi cổ phiếu, vàng và BTC bị bán đồng loạt — dấu hiệu margin call chéo tài sản, nhà đầu tư bán mọi thứ để gom USD.',
    flow: 'Mọi tài sản → USD tiền mặt',
    playbook: [
      'Ưu tiên tỷ trọng tiền mặt/USD, hạn chế dùng margin',
      'Chưa vội bắt đáy vàng & crypto khi DXY còn tăng',
      'Canh DXY đảo chiều + VIX hạ nhiệt để quay lại thị trường',
    ],
    vn: 'Áp lực tỷ giá USD/VND tăng, khối ngoại dễ bán ròng → VN-Index chịu sức ép, nhóm vốn hóa lớn & chứng khoán dễ bị bán.',
  },
  RISK_OFF: {
    title: 'FLIGHT TO SAFETY',
    vi: 'Risk-off · Trú ẩn an toàn',
    emoji: '🛡️',
    color: '#FBBF24',
    bg: 'linear-gradient(135deg, rgba(120,53,15,.55), rgba(17,24,39,.6))',
    verdict:
      'Dòng tiền rút khỏi cổ phiếu và crypto, chuyển vào trái phiếu chính phủ và vàng; JPY thường mạnh lên khi carry-trade bị thu hẹp.',
    flow: 'Cổ phiếu & Crypto → Trái phiếu, Vàng, JPY',
    playbook: [
      'Giảm beta danh mục, ưu tiên cổ phiếu phòng thủ',
      'Vàng & trái phiếu dài hạn là nơi trú ẩn',
      'Canh VIX đạt đỉnh và lợi suất ngừng giảm để tái gia nhập',
    ],
    vn: 'VN-Index thường biến động theo tâm lý toàn cầu; nhóm phòng thủ (điện, nước, tiêu dùng thiết yếu) giữ giá tốt hơn.',
  },
  RISK_ON: {
    title: 'RISK-ON',
    vi: 'Bơm thanh khoản · Khẩu vị rủi ro cao',
    emoji: '🚀',
    color: '#2DD4BF',
    bg: 'linear-gradient(135deg, rgba(19,78,74,.6), rgba(17,24,39,.6))',
    verdict:
      'USD suy yếu, lợi suất hạ nhiệt — thanh khoản rẻ đang chảy mạnh vào cổ phiếu tăng trưởng, thị trường mới nổi và crypto.',
    flow: 'USD tiền mặt → Cổ phiếu tăng trưởng, EM, Crypto',
    playbook: [
      'Ưu tiên tài sản beta cao: công nghệ, EM, BTC/ETH',
      'Theo xu hướng, nâng dần trailing stop',
      'Canh DXY bật tăng trở lại hoặc US10Y vượt đỉnh gần nhất',
    ],
    vn: 'DXY yếu giúp tỷ giá ổn định, khối ngoại dễ mua ròng → tích cực cho VN-Index, nhóm chứng khoán, ngân hàng, bất động sản.',
  },
  STAGFLATION: {
    title: 'STAGFLATION',
    vi: 'Cú sốc năng lượng · Lạm phát đình trệ',
    emoji: '🔥',
    color: '#FB923C',
    bg: 'linear-gradient(135deg, rgba(124,45,18,.6), rgba(17,24,39,.6))',
    verdict:
      'Dầu, vàng và lợi suất cùng tăng trong khi cổ phiếu giảm — lạm phát từ phía cung buộc ngân hàng trung ương giữ lãi suất cao lâu hơn, bóp biên lợi nhuận doanh nghiệp.',
    flow: 'Cổ phiếu & Trái phiếu → Dầu, Vàng, Hàng hóa',
    playbook: [
      'Hàng hóa & năng lượng là nơi giữ giá trị',
      'Tránh cổ phiếu tăng trưởng định giá cao, nhạy lãi suất',
      'Canh dầu Brent gãy xu hướng & lợi suất 10Y quay đầu',
    ],
    vn: 'Giá xăng dầu đẩy CPI trong nước, rủi ro lãi suất tăng; nhóm dầu khí hưởng lợi, nhóm hàng không/logistic chịu áp lực.',
  },
  ROTATION: {
    title: 'ROTATION',
    vi: 'Phân hóa · Dòng tiền xoay vòng',
    emoji: '🔄',
    color: '#94A3B8',
    bg: 'linear-gradient(135deg, rgba(51,65,85,.55), rgba(17,24,39,.6))',
    verdict:
      'Không có pha vĩ mô áp đảo; tín hiệu giữa các khu vực và lớp tài sản đang phân kỳ — dòng tiền xoay vòng chọn lọc thay vì đồng loạt.',
    flow: 'Dòng tiền xoay vòng chọn lọc',
    playbook: [
      'Chọn lọc theo câu chuyện riêng của từng thị trường',
      'Giảm quy mô vị thế, tránh FOMO',
      'Chờ tín hiệu xác nhận từ DXY & US10Y để định hướng pha tiếp theo',
    ],
    vn: 'VN-Index vận động theo câu chuyện nội tại (KQKD, dòng tiền nội, chính sách) nhiều hơn yếu tố toàn cầu.',
  },
};

export const FLOW_TEXT: Record<string, string> = {
  USD: 'Tiền đang rút về USD tiền mặt',
  UST: 'Tiền đang trú ẩn vào trái phiếu Mỹ',
  GOLD: 'Vàng & hàng hóa đang hút vốn',
  EQ: 'Chứng khoán toàn cầu đang hút vốn',
  CRYPTO: 'Crypto đang là nam châm dòng tiền',
};

/** Buckets that are consistent with each regime's narrative */
const REGIME_BUCKETS: Record<RegimeId, string[]> = {
  CASH_IS_KING: ['USD'],
  RISK_OFF: ['UST', 'GOLD', 'USD'],
  RISK_ON: ['EQ', 'CRYPTO'],
  STAGFLATION: ['GOLD'],
  ROTATION: [],
};
const REGIME_HEADLINE: Record<RegimeId, string> = {
  CASH_IS_KING: 'Tiền đang rút về USD tiền mặt',
  RISK_OFF: 'Tiền đang trú ẩn vào Trái phiếu & Vàng',
  RISK_ON: 'Tiền đang đổ vào tài sản rủi ro',
  STAGFLATION: 'Tiền đang chảy vào Hàng hóa & Năng lượng',
  ROTATION: '',
};

export function headline(r: RegimeResult): string {
  if (r.regime === 'ROTATION') {
    return `Phân hóa — ${r.leader.name} dẫn đầu (${r.leader.move >= 0 ? '+' : ''}${r.leader.move.toFixed(2)}%)`;
  }
  // Magnet agrees with the regime → name it precisely; otherwise keep the regime story
  return REGIME_BUCKETS[r.regime].includes(r.magnet.id) ? FLOW_TEXT[r.magnet.id] : REGIME_HEADLINE[r.regime];
}
