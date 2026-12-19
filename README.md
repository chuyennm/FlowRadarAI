# FlowRadar AI 📡

**"Tiền mặt là Vua, hay dòng tiền toàn cầu đang chảy vào đâu?"** — PWA offline-first, nhìn là ra nhận định.

🔗 **App:** https://chuyennm.github.io/FlowRadarAI/

## Tính năng

| Khối | Mô tả |
|---|---|
| **Regime Engine** (`src/engine/regimeEngine.ts`) | Engine định lượng chạy trên máy (0 token), phân loại 5 pha: 👑 Cash is King · 🛡️ Flight to Safety · 🚀 Risk-On · 🔥 Stagflation · 🔄 Rotation. Mỗi điều kiện được chấm theo *mức độ* (0–1) so với ngưỡng nhiễu → điểm tin cậy, checklist tín hiệu, playbook và tác động tới VN-Index. Chuyển đổi khung 24H / 7 ngày. |
| **Capital Flow Heatmap** | 5 rổ: USD · Trái phiếu Mỹ · Vàng & Hàng hóa · Chứng khoán toàn cầu · Crypto, chuẩn hóa theo biến động (σ) → chỉ ra **nam châm dòng tiền #1**. |
| **La Bàn Thanh Khoản** | DXY, US10Y, US02Y (+ spread 10Y-2Y, cảnh báo đảo ngược), VIX (thang Tham lam → Hoảng loạn), USD/JPY + **đường cong lợi suất** hôm nay vs 1 tháng trước. |
| **Bảng thị trường 3 châu lục** | 9 chỉ số (Mỹ/Âu/Á), Vàng, Brent, BTC, ETH, USDT.D — sparkline 1 tháng, % 24H/7N, vị trí trong biên 52 tuần, trạng thái phiên giao dịch. |
| **Gemini AI (BYOK)** | Key lưu trong `localStorage`, chỉ gửi tới `generativelanguage.googleapis.com`. Payload nén ~180 token, streaming, chọn model tùy ý (tải danh sách từ API). |
| **Tiết kiệm token** | Chỉ tự gọi AI khi: đổi pha · cú sốc (DXY ≥0.8%, Vàng ≥2%, CK ≥2%, BTC ≥4% kể từ lần trước) · quá 4 giờ. Còn lại dùng bản cache trong IndexedDB. Có nút **Phân Tích Lại Ngay**. |
| **Hỏi đáp vĩ mô** | Drawer chat được nạp sẵn snapshot thị trường realtime, lưu lịch sử trên máy. |
| **PWA** | Cài lên điện thoại: Android/Desktop dùng prompt gốc, iOS có hướng dẫn 2 bước, tự ẩn khi đã cài. Service Worker + IndexedDB → mở tức thì, chạy offline. |
- **Chu kỳ lãi suất Fed** (tầm nhìn 6–24 tháng): xếp pha Đáy → Đầu tăng → Cuối tăng → Đỉnh → Đầu giảm → Đang giảm từ chuỗi quyết định lãi suất thực của Fed (FRED, từ 1982), kèm 2Y−Fed, CPI, PCE lõi, thất nghiệp, quy tắc Sahm, đường cong 10Y−2Y và thống kê S&P/vàng 12–24 tháng sau mỗi pha từ 1985. Đổi pha → push.
- **Dòng tiền Việt Nam**: tỷ giá Vietcombank & liên ngân hàng, vàng SJC/nhẫn (PNJ), chênh SJC so với thế giới, khối ngoại HOSE 30 phiên.
- **Kiểm chứng engine**: chạy lại engine trên giá đóng cửa 2 năm + ghi trực tiếp mỗi ngày; đo lợi nhuận 1/5/20 phiên sau mỗi pha, tỷ lệ đúng hướng so với nền và sai số 2σ.
- **Tự giám sát**: kênh ntfy 🩺 báo khi nguồn dữ liệu lỗi > 1 giờ; workflow tự bật lại lịch cron mỗi ngày (GitHub tắt cron sau 60 ngày repo không hoạt động).
- **Báo khối ngoại** (kênh ntfy riêng): mua/bán ròng HOSE trên 1.000 tỷ và gấp đôi trung vị 20 phiên, hoặc chuỗi 5/10/15 phiên cùng chiều trên 2.500 tỷ; chỉ xét phiên đã đóng (sau 15:30).
- **Bàn phân tích Vàng**: xu hướng/đi ngang khung Ngày–Tuần–Tháng (EMA, ADX, ATR, đỉnh đáy), kịch bản mua/bán có vùng chờ – mức vô hiệu – mục tiêu, trạng thái đứng ngoài, cảnh báo đột biến, máy tính khối lượng theo rủi ro, phân tích Gemini, và kênh ntfy khi giá chạm vùng.
- **Quỹ lớn & vàng**: số tấn mua/bán từng phiên của GLD, GLDM (Mỹ) và Huaan 518880 (Trung Quốc, ước tính từ số chứng chỉ quỹ), vị thế quỹ đầu cơ COMEX theo CFTC, tín hiệu đồng thuận và push vào kênh vàng. Kiểm chứng 2023–2026: đồng thuận đến sau khi giá đã chạy, không có tính dự báo.

## Kiến trúc dữ liệu

Yahoo Finance chặn CORS từ trình duyệt, nên dữ liệu đi theo nhiều lớp:

1. **GitHub Actions (cron 15 phút)** → `scripts/fetch-snapshot.mjs` lấy Yahoo + US Treasury (yield curve chính thức) + VNDirect + CoinGecko, ghi `data/snapshot.json`, build và deploy.
2. **Trình duyệt** tải snapshot cùng origin, rồi phủ dữ liệu **live** từ các API cho phép CORS: CoinGecko (BTC/ETH/USDT.D), Gold-API (XAU spot), VNDirect (VN-Index).
3. Khi snapshot cũ hơn 20 phút → thử Yahoo qua CORS proxy công cộng (best-effort).
4. Offline → snapshot gần nhất trong IndexedDB, hoặc snapshot đóng gói sẵn lúc build.

## Phát triển

```bash
npm install
npm run snapshot   # lấy dữ liệu thật vào public/data/snapshot.json
npm run dev
npm test           # unit test engine + AI throttle
npm run build && npm run preview
```

## Deploy

Repo → **Settings → Pages → Source: GitHub Actions**. Mỗi lần push `main` hoặc mỗi 15 phút, workflow `.github/workflows/deploy.yml` tự fetch dữ liệu, test, build và deploy.

> ⚠️ Chỉ mang tính tham khảo, không phải khuyến nghị đầu tư.
