/** "Chỉ số này nói lên điều gì?" — plain-Vietnamese explainers for the compass & key assets. */
export interface Guide {
  title: string;
  what: string;
  why: string[];
  levels?: { range: string; label: string; tone: 'good' | 'neutral' | 'warn' | 'bad'; note: string }[];
  patterns: string[];
  /** Live interpretation of the current reading */
  read?: (v: number) => string;
}

export const GUIDES: Record<string, Guide> = {
  VIX: {
    title: 'VIX – "Chỉ số sợ hãi" của Phố Wall',
    what:
      'VIX đo mức biến động mà thị trường KỲ VỌNG cho S&P 500 trong 30 ngày tới, tính từ giá quyền chọn (options). Khi nhà đầu tư lo sợ, họ đổ xô mua quyền chọn bán để bảo hiểm danh mục → giá bảo hiểm đắt lên → VIX tăng. VIX = 20 nghĩa là thị trường đang định giá S&P dao động khoảng ±20%/năm, tương đương ~±1,25% mỗi ngày.',
    why: [
      'Nhiệt kế tâm lý toàn cầu: VIX tăng vọt thường đi cùng cổ phiếu, crypto bị bán và USD mạnh lên.',
      'Quỹ "nhắm mục tiêu biến động" và quỹ risk-parity tự động bán tài sản khi VIX tăng → cú bán tháo lan rộng.',
      'Thường chạy NGƯỢC chiều S&P 500: S&P giảm thì VIX tăng. Khi cả hai cùng tăng là tín hiệu bất thường.',
      'Là một trong 4 trụ của La bàn dòng tiền: engine dùng VIX > 24 như tín hiệu "Cash is King".',
    ],
    levels: [
      { range: '< 14', label: 'Tự mãn', tone: 'good', note: 'Thị trường chủ quan, rủi ro bị bất ngờ cao' },
      { range: '14 – 20', label: 'Bình thường', tone: 'neutral', note: 'Môi trường đầu tư ổn định' },
      { range: '20 – 24', label: 'Lo lắng', tone: 'neutral', note: 'Bắt đầu phòng thủ' },
      { range: '24 – 30', label: 'Sợ hãi', tone: 'warn', note: 'Giảm đòn bẩy, dòng tiền rút khỏi rủi ro' },
      { range: '> 30', label: 'Hoảng loạn', tone: 'bad', note: 'Bán tháo; đỉnh VIX hay trùng đáy ngắn hạn' },
    ],
    patterns: [
      'VIX vọt > 30 rồi quay đầu giảm trong khi giá còn yếu → thường là vùng đáy ngắn hạn ("bán khi người khác tham lam, mua khi người khác sợ hãi").',
      'S&P tăng mà VIX cũng tăng → đà tăng thiếu niềm tin (phân kỳ).',
      'VIX < 14 kéo dài → thị trường dễ có cú giật mạnh.',
      'VIX tăng + DXY tăng + Vàng & BTC giảm → "Cash is King".',
    ],
    read: (v) =>
      v < 14 ? 'Thị trường đang TỰ MÃN – ít ai phòng hộ.'
        : v < 20 ? 'Tâm lý BÌNH THƯỜNG – chưa có dấu hiệu hoảng sợ.'
          : v < 24 ? 'Bắt đầu LO LẮNG – nhà đầu tư tăng mua bảo hiểm.'
            : v < 30 ? 'Đang SỢ HÃI – dòng tiền rút khỏi tài sản rủi ro.'
              : 'HOẢNG LOẠN – bán tháo diện rộng, theo dõi thời điểm VIX đạt đỉnh.',
  },
  DXY: {
    title: 'DXY – Sức mạnh đồng USD',
    what: 'Chỉ số đo giá trị USD so với rổ 6 đồng tiền lớn (EUR chiếm ~58%, JPY, GBP, CAD, SEK, CHF).',
    why: [
      'USD là tiền tệ dự trữ & đồng tiền vay nợ của thế giới: USD mạnh = thanh khoản toàn cầu bị hút về Mỹ.',
      'DXY tăng thường gây áp lực lên vàng, crypto, cổ phiếu thị trường mới nổi và tỷ giá USD/VND.',
    ],
    levels: [
      { range: '< 95', label: 'USD yếu', tone: 'good', note: 'Thuận lợi cho EM, hàng hóa, crypto' },
      { range: '95 – 105', label: 'Trung tính', tone: 'neutral', note: '' },
      { range: '> 105', label: 'USD rất mạnh', tone: 'bad', note: 'Siết thanh khoản toàn cầu' },
    ],
    patterns: ['DXY ↑ + Vàng ↓ + BTC ↓ → Bán mọi thứ lấy USD.', 'DXY ↓ + EM ↑ → Dòng vốn về thị trường mới nổi.'],
  },
  US10Y: {
    title: 'US10Y – Lợi suất trái phiếu Mỹ 10 năm',
    what: 'Lãi suất chính phủ Mỹ trả cho khoản vay 10 năm — "giá của tiền" làm chuẩn cho vay thế chấp, định giá cổ phiếu toàn cầu.',
    why: [
      'Lợi suất tăng = chi phí vốn tăng → cổ phiếu tăng trưởng & bất động sản bị định giá thấp lại.',
      'Lợi suất giảm mạnh khi cổ phiếu giảm = dòng tiền trú ẩn vào trái phiếu (Risk-off).',
      '1bp (basis point) = 0,01%. Biến động > 10bp/ngày là lớn.',
    ],
    patterns: ['US10Y ↑ ≥ 7bp + Nasdaq ↓ → Lợi suất bóp định giá.', 'US10Y ↑ + Dầu ↑ + Vàng ↑ → Lo ngại lạm phát đình trệ.'],
  },
  US02Y: {
    title: 'US02Y – Lợi suất 2 năm',
    what: 'Phản ánh kỳ vọng của thị trường về lãi suất Fed trong 1–2 năm tới.',
    why: ['Nhạy với tin việc làm, lạm phát và phát biểu của Fed hơn kỳ hạn 10 năm.', 'Chênh lệch 10Y−2Y âm (đảo ngược) từng báo trước nhiều cuộc suy thoái.'],
    patterns: ['US02Y giảm nhanh hơn US10Y → thị trường đặt cược Fed sắp hạ lãi suất.'],
  },
  USDJPY: {
    title: 'USD/JPY – Phong vũ biểu Carry-trade',
    what: 'Số Yên đổi được 1 USD. Lãi suất Nhật thấp khiến nhà đầu tư vay Yên để mua tài sản lợi suất cao khắp thế giới (carry-trade).',
    why: [
      'USD/JPY giảm mạnh (Yên tăng giá) → các vị thế vay Yên buộc phải đóng → bán tháo tài sản toàn cầu.',
      'Yên cũng là tài sản trú ẩn: Yên mạnh lên khi thị trường sợ hãi.',
    ],
    patterns: ['USD/JPY ↓ ≥ 1% + Nikkei ↓ → Rã carry-trade.'],
  },
  USDTD: {
    title: 'USDT.D – Tỷ trọng Tether trong crypto',
    what: 'Phần trăm vốn hóa của USDT trên tổng vốn hóa crypto — đo lượng "tiền mặt đứng ngoài" trong hệ crypto.',
    why: ['USDT.D tăng = nhà đầu tư bán coin về stablecoin (risk-off trong crypto).', 'USDT.D giảm = tiền từ stablecoin quay lại mua BTC/altcoin.'],
    patterns: ['USDT.D ↑ + BTC ↓ → Crypto rút về stablecoin.'],
  },
  XAU: {
    title: 'Vàng – Tài sản trú ẩn ngàn năm',
    what: 'Giá vàng giao ngay tính bằng USD/ounce.',
    why: ['Tăng khi lãi suất thực giảm, USD yếu, hoặc khi có rủi ro địa chính trị.', 'Bị bán khi cần tiền mặt khẩn cấp (margin call) dù đang có khủng hoảng.'],
    patterns: ['Vàng ↑ + DXY ↑ → Trú ẩn kép.', 'Vàng ↓ cùng BTC & cổ phiếu → thiếu thanh khoản USD.'],
  },
  BRENT: {
    title: 'Dầu Brent – Nhịp tim lạm phát',
    what: 'Giá dầu thô chuẩn quốc tế (USD/thùng).',
    why: ['Ảnh hưởng trực tiếp CPI và kỳ vọng lãi suất.', 'Việt Nam nhập khẩu xăng dầu → dầu tăng gây áp lực tỷ giá & lạm phát trong nước.'],
    patterns: ['Dầu ↑ ≥ 3% → Cú sốc năng lượng.', 'Dầu ↑ + Vàng ↑ + US10Y ↑ + CK ↓ → Lạm phát đình trệ.'],
  },
};
