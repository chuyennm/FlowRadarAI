/**
 * Vietnamese explanations for recurring US macro releases.
 * Matched by regex against the ForexFactory title (first match wins).
 */
export interface NewsInfo {
  vi: string;
  why: string;
  /** How a beat (actual > forecast) usually moves USD */
  hot?: string;
}

const G: [RegExp, NewsInfo][] = [
  [/Non-Farm Employment Change|Nonfarm/i, { vi: 'Bảng lương phi nông nghiệp (NFP)', why: 'Tin việc làm quan trọng nhất tháng. Thị trường lao động mạnh → Fed khó cắt lãi suất.', hot: 'Cao hơn dự báo → USD ↑, lợi suất ↑, vàng ↓' }],
  [/Unemployment Rate/i, { vi: 'Tỷ lệ thất nghiệp', why: 'Thất nghiệp tăng là dấu hiệu kinh tế chậm lại, mở đường cho Fed nới lỏng.', hot: 'Cao hơn dự báo → USD ↓, vàng ↑' }],
  [/Average Hourly Earnings/i, { vi: 'Thu nhập bình quân theo giờ', why: 'Đo áp lực lạm phát tiền lương.', hot: 'Cao hơn dự báo → USD ↑' }],
  [/Core CPI/i, { vi: 'CPI lõi (bỏ thực phẩm & năng lượng)', why: 'Thước đo lạm phát Fed theo dõi sát nhất cùng PCE lõi.', hot: 'Cao hơn dự báo → USD ↑, US10Y ↑, cổ phiếu & BTC ↓' }],
  [/\bCPI\b/i, { vi: 'Chỉ số giá tiêu dùng (CPI)', why: 'Lạm phát tổng thể, ảnh hưởng trực tiếp kỳ vọng lãi suất.', hot: 'Cao hơn dự báo → USD ↑' }],
  [/Core PCE/i, { vi: 'PCE lõi – thước đo lạm phát ưa thích của Fed', why: 'Fed đặt mục tiêu lạm phát 2% dựa trên chỉ số này.', hot: 'Cao hơn dự báo → USD ↑, lợi suất ↑' }],
  [/\bPCE\b/i, { vi: 'Chỉ số giá chi tiêu tiêu dùng (PCE)', why: 'Lạm phát theo chi tiêu thực tế của hộ gia đình.', hot: 'Cao hơn dự báo → USD ↑' }],
  [/\bPPI\b/i, { vi: 'Chỉ số giá sản xuất (PPI)', why: 'Lạm phát đầu vào, thường dẫn trước CPI.', hot: 'Cao hơn dự báo → USD ↑' }],
  [/Federal Funds Rate|FOMC Statement|Interest Rate Decision/i, { vi: 'Quyết định lãi suất Fed (FOMC)', why: 'Sự kiện lớn nhất với dòng tiền toàn cầu: quyết định giá của đồng USD.', hot: 'Diều hâu hơn kỳ vọng → USD ↑, mọi tài sản rủi ro ↓' }],
  [/FOMC Press Conference/i, { vi: 'Họp báo Chủ tịch Fed sau FOMC', why: 'Định hướng chính sách (forward guidance) thường gây biến động mạnh hơn cả quyết định lãi suất.' }],
  [/FOMC Meeting Minutes/i, { vi: 'Biên bản họp FOMC', why: 'Hé lộ quan điểm nội bộ Fed, cho tín hiệu về lộ trình lãi suất.' }],
  [/Fed Chair|Powell|Fed .*Speaks/i, { vi: 'Phát biểu của lãnh đạo Fed', why: 'Một câu nói có thể làm thay đổi kỳ vọng lãi suất của cả thị trường.' }],
  [/GDP/i, { vi: 'Tăng trưởng GDP', why: 'Sức khỏe tổng thể nền kinh tế Mỹ.', hot: 'Cao hơn dự báo → USD ↑' }],
  [/ISM Manufacturing/i, { vi: 'PMI sản xuất ISM', why: '> 50 là mở rộng, < 50 là thu hẹp. Dẫn báo chu kỳ kinh tế.', hot: 'Cao hơn dự báo → USD ↑' }],
  [/ISM Services|ISM Non-Manufacturing/i, { vi: 'PMI dịch vụ ISM', why: 'Dịch vụ chiếm khoảng 70% kinh tế Mỹ.', hot: 'Cao hơn dự báo → USD ↑' }],
  [/Flash .*PMI/i, { vi: 'PMI sơ bộ S&P Global', why: 'Dữ liệu sớm nhất về hoạt động kinh tế trong tháng.' }],
  [/Retail Sales/i, { vi: 'Doanh số bán lẻ', why: 'Đo sức tiêu dùng, động lực chính của kinh tế Mỹ.', hot: 'Cao hơn dự báo → USD ↑' }],
  [/Unemployment Claims|Jobless Claims/i, { vi: 'Đơn xin trợ cấp thất nghiệp lần đầu', why: 'Dữ liệu việc làm hàng tuần, phản ánh nhanh thị trường lao động.', hot: 'Cao hơn dự báo → USD ↓' }],
  [/JOLTS/i, { vi: 'Số việc làm còn trống (JOLTS)', why: 'Đo nhu cầu tuyển dụng, Fed rất quan tâm.', hot: 'Cao hơn dự báo → USD ↑' }],
  [/ADP/i, { vi: 'Việc làm khu vực tư nhân ADP', why: 'Thường được xem là tín hiệu sớm cho NFP.', hot: 'Cao hơn dự báo → USD ↑' }],
  [/Consumer Confidence|Consumer Sentiment/i, { vi: 'Niềm tin người tiêu dùng', why: 'Tâm lý chi tiêu; UoM còn có kỳ vọng lạm phát.', hot: 'Cao hơn dự báo → USD ↑' }],
  [/Inflation Expectations/i, { vi: 'Kỳ vọng lạm phát', why: 'Fed theo dõi để tránh lạm phát "neo" ở mức cao.' }],
  [/Durable Goods/i, { vi: 'Đơn hàng hàng bền', why: 'Phản ánh đầu tư doanh nghiệp.', hot: 'Cao hơn dự báo → USD ↑' }],
  [/Pending Home Sales|Existing Home Sales|New Home Sales|Building Permits|Housing Starts/i, { vi: 'Dữ liệu nhà ở', why: 'Lĩnh vực nhạy cảm nhất với lãi suất.' }],
  [/Treasury Currency Report|Trade Balance/i, { vi: 'Cán cân thương mại', why: 'Ảnh hưởng dòng USD đi/về giữa Mỹ và thế giới.' }],
  [/Bank Holiday|Holiday/i, { vi: 'Ngày nghỉ lễ', why: 'Thanh khoản mỏng, thị trường Mỹ nghỉ hoặc đóng cửa sớm.' }],
];

export function newsInfo(title: string): NewsInfo | null {
  for (const [re, info] of G) if (re.test(title)) return info;
  return null;
}
