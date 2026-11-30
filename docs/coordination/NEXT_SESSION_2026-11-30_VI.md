# Bàn giao sang phiên mới (2026-11-30)

**Nhánh:** `claude/cg72-phase-2-continue-9pzx7p`
**HEAD lúc bàn giao:** commit chứa file này. Kiểm tra `git log -1`; commit liền trước là `fb9f287`.
**Bộ test đầy đủ lần cuối:** 96 file, 594 test, tất cả đạt (trên `fb9f287`).
**Chi tiết từng việc:** đọc các mục 2026-11-29 và 2026-11-30 ở đầu `docs/coordination/AI_HANDOFF.md`.

## 1. Đã làm trong phiên 2026-11-29 → 2026-11-30

| Mã | Nội dung | Commit |
|---|---|---|
| FLEET-01 | `navy.strength` là số tàu thật, giá tàu theo năm, migrate bản lưu cũ | `1ad1e61` |
| TRADE-01 | Tuyến thương mại cho người chơi (độ mở theo hàng, tàu hộ tống, thẩm quyền) | `ab9cb1a` |
| ROYAL-01 | Đặc quyền hoàng gia (6 loại, nghỉ giữa hai lần dùng, hết khi đổi quân vương) | `281dc52` |
| FLEET-02 | Nhập dữ liệu hải quân có nguồn (ChatGPT CG-152/153), thành phần hạm đội theo vai trò, `tools/navy-calib.ts` | `f20f91c` |
| NAVY-CAL-01 | AI chi hải quân theo nhu cầu (hải ngoại, thương mại, chạy đua, cường quốc); chỉnh lại giá tàu 1890–1950 | `f27123c` |
| MIL-06 | 14 công nghệ học thuyết, 22 lớp tàu, lính dù, thủy quân lục chiến, pháo tự hành | `e4961dd` |
| MIL-05a | Học thuyết riêng cho quân đoàn, lựa chọn động viên | `b00b24c` |
| FLEET-03 | Hạm đội và nhiệm vụ (tuần tra, hộ tống, phong tỏa, cướp tuyến) | `06b22fc` |
| AI-MECH-02 | AI Sandbox dùng hạm đội và lựa chọn động viên | `960b944` |
| AMPHIB-01 | Tàu đổ bộ và thủy quân lục chiến tăng sức đổ bộ | `18f1e2d` |
| UI-OUTLINER-01 | Cột tổng quan bên phải kiểu V3 | `41aac91` |
| UI-STATEACT-01 | Thanh hành động theo bang (sắc lệnh) | `1e6b782` |
| MIL-05b | Tiểu đoàn lưu thật, nút +/−, thẻ quân đoàn kiểu V3, giới hạn tuyển quân | `2b101ad`, `f3b3ca5` |
| MIL-05c | 31 vùng chiến lược, tổng hành dinh theo vùng, huy hiệu trên bản đồ | `e2d9be4` |
| ECON-ORDERS-01 | Đơn bán / Đơn mua theo nguồn trong cửa sổ hàng hóa | `fb9f287` |
| Ảnh | Than, súng, lúa mì (ảnh thật; LoC và Commons) | `23e287d`, `d2cea09`, `d7bff3e` |

## 2. Kế hoạch theo 17 ảnh V3 owner gửi (đang làm dở)

1. **Bố cục.** Đã có cột tổng quan và thanh hành động. Còn thiếu:
   - danh sách thông báo ở góc dưới phải;
   - chế độ chọn bang trên bản đồ khi ban sắc lệnh;
   - thanh hành động cho màn hình dọc.
2. **Quân đoàn.** Phần chính đã xong. Còn thiếu:
   - loại đơn vị mặc định riêng cho từng quân đoàn;
   - doanh trại và trại tuyển quân dạng công trình (cần cân chỉnh kinh tế AI trước khi thêm).
3. **Hàng hóa.** Đã có Đơn bán / Đơn mua. Còn thiếu:
   - thuế quan riêng theo từng hàng;
   - biểu đồ giá (phải lưu lịch sử giá ngoài trạng thái mô phỏng, giống cách làm bảng đơn hàng).
4. **Việc tiếp theo nên làm:**
   - Trang Chính trị tổng quan một trang: nguyên thủ, trung thành và cực đoan, phong trào, người cổ động, hành lang, bầu cử.
   - Cửa sổ Hiệp ước hai cột, có chân dung hai nguyên thủ.
   - Giao diện Ván ngoại giao.
5. **Khác:**
   - Cân chỉnh kinh tế để GDP Mỹ, Nhật, Nga đúng hơn. Hiện hải quân các nước này thiếu nặng vì kinh tế mô phỏng quá nhỏ (xem `docs/research/navy/NAVY_CALIB_*`).
   - Lý do Đức vẫn là PRU trong seed 1.

## 3. Quy tắc đã rút ra trong phiên (nhớ giữ)

- **Báo cáo không lưu thì để ngoài `GameState`.** Bảng lưu theo trạng thái (WeakMap) sẽ không tới được giao diện vì mô phỏng chạy trong Worker. Cách đúng: `SimCore.handle` gắn báo cáo vào phản hồi, rồi `simHost.adoptReports` gắn nó vào bản sao trạng thái phía giao diện. Mẫu: ECON-ORDERS-01.
- **Bộ nhớ đệm trong mô phỏng phải tính lại theo tick, không theo năm.** Đệm theo năm làm lệch tính xác định khi lưu/nạp; test `s0-save-determinism` sẽ bắt.
- **Tính năng kiểu V3 mới: mặc định chỉ người chơi dùng.** AI chế độ Lịch sử không đổi. AI Sandbox có thể dùng qua `aiMechanics` hoặc `aiMilitaryMechanics`.
- **Kiểm tra giao diện:**
  1. Chạy `npx vite build`.
  2. Chạy `tools/ui-one.ts`, hoặc một script Playwright tạm trong `tools/`; script tạm phải xóa trước khi commit.
  3. Chụp ở khổ 915×412.
- **Ảnh minh họa:**
  - Wikimedia chặn môi trường này (lỗi 429).
  - Dùng LoC qua `tools/media/loc_candidates.py` và `tools/media/loc_ingest.py`.
  - Hoặc dùng file gốc owner gửi, qua `tools/media/local_illustration_ingest.py`.
  - Chỉ dùng ảnh AI khi không có ảnh thật.
- **Trình tự trước khi commit thay đổi engine:**
  1. `npx tsc --noEmit -p .`
  2. test nhắm đúng phần đổi;
  3. bộ test đầy đủ (khoảng 18 phút; chạy nền rồi chờ).

## 4. Lời nhắn mở phiên mới (owner dán vào)

> Đọc CLAUDE.md, docs/coordination/NEXT_SESSION_2026-11-30_VI.md và các mục 2026-11-30 trong docs/coordination/AI_HANDOFF.md.
> Branch: claude/cg72-phase-2-continue-9pzx7p. Kiểm tra HEAD khớp origin trước khi làm.
> Làm tiếp kế hoạch giao diện và cơ chế giống Victoria 3 theo mục 2, bắt đầu từ mục 2.4 (trang Chính trị tổng quan, cửa sổ Hiệp ước hai cột).
> Mỗi phần có test và ảnh chụp kiểm tra. Chạy bộ test đầy đủ trước khi commit thay đổi engine. Ghi báo cáo vào AI_HANDOFF.md.
