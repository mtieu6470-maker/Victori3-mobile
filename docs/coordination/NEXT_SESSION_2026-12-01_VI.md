# Bàn giao sang phiên mới (2026-12-01)

**Nhánh:** `claude/cg72-phase-2-continue-9pzx7p`
**HEAD lúc bàn giao:** commit chứa file này; commit liền trước là `70c11ac`.
**Bộ test đầy đủ lần cuối:** 108 file, 639 test, tất cả đạt (trên `96a4cd5`); `tsc` sạch.
**Chi tiết từng việc:** các mục "2026-11-30 (Sonnet/Opus session)" ở đầu `docs/coordination/AI_HANDOFF.md` (mỗi mã việc một mục).

## 1. Đã làm trong phiên 2026-11-30 (21 commit, từ `498638f` đến `70c11ac`)

| Nhóm | Mã | Nội dung chính |
|---|---|---|
| Chính trị | POL-OVERVIEW-01 | Trang Chính trị tổng quan: nguyên thủ, trung thành/cực đoan (trung thành là ước tính), nhóm lợi ích, phong trào, hành lang, bầu cử |
| Ngoại giao | TREATY-UI-01 | Cửa sổ hiệp ước hai cột, chân dung hai nguyên thủ |
| | TREATY-02 / 02b | Hiệp ước song phương: AI tự rút khi không còn muốn (quan hệ, điều khoản, kinh tế, bất ổn, chiến tranh); chiến tranh làm vô hiệu |
| | DIPLO-PLAY-01b | Thẻ khủng hoảng kiểu V3; áp lực trong nước làm AI dễ lùi bước |
| | TREATY-TRADE-01 | Hàng dư bán sang đối tác hiệp ước (ưu đãi thương mại 50 %, tối huệ quốc 30 %) |
| Giao diện | UI-NOTICE-01/01b | Danh sách thông báo góc dưới phải, chỉ hiện trên bản đồ trống |
| | UI-STATEPICK-01, UI-STATEACT-02 | Chọn bang trên bản đồ để ban sắc lệnh; thanh hành động bang cho màn dọc; các dòng thông báo một dòng ngang |
| Kinh tế | TARIFF-02 / 03 | Thuế quan theo từng hàng; AI Sandbox tự đặt |
| | ECON-PRICE-01 | Biểu đồ giá theo tháng (ghi phía giao diện, không vào bản lưu) |
| | MARKET-01 / 02 / 02b | Chủ thị trường; thị trường chung; thị trường nhiều tầng theo mức tự trị chư hầu (bảo hộ, triều cống, liên minh cá nhân giữ thị trường riêng); thuế quan chỉ chủ thị trường thu; bang sáp nhập/chưa sáp nhập (chỉ để hiển thị) |
| | CAL-COTTON-01 / 02 | Dệt thủ công dùng bông; mức tiếp cận thị trường của chư hầu theo đường sắt; bông Ấn không còn lấn át bông Mỹ |
| | PRICE-01 | Đường cung cầu dốc hơn (thừa 10× → 0,25; thiếu 4× → 2,3), giữ hiệu chỉnh GDP trong 2 % |
| Bất ổn | REVOLT-01 | Nổi loạn địa phương (đói, nghèo, dân tộc, chính trị); nhượng bộ / đàn áp |
| | REVOLUTION-01 | Cách mạng kiểu V3 từ phong trào bị từ chối → thanh tiến độ → nội chiến (Sandbox + nước người chơi) |
| Công ty | CO-4 / CO-5 | Công ty tăng năng suất cơ sở theo thịnh vượng; hàng uy tín; trụ sở; điểm cộng toàn ngành |
| | FOREIGN-INV-01 | Đầu tư nước ngoài theo quyền đầu tư; cổ tức 6 %/năm; tịch thu khi chiến tranh |
| Tài liệu | — | Cập nhật 9 dòng bảng đối chiếu V3 (`docs/audit/GLOBAL_VICTORIA3_FEATURE_PARITY_MATRIX.csv`) |

## 2. Quyết định của owner trong phiên (giữ nguyên)

- Thị trường theo mức tự trị: thuộc địa, bù nhìn, chư hầu, phiên vương, công ty đặc quyền, lãnh thổ tự trị, chư hầu tự trị **vào** thị trường chính quốc; xứ bảo hộ, triều cống, liên minh cá nhân **giữ riêng**. Bảo hộ nộp ít hơn tự trị và thuộc địa.
- Phiên vương Ấn Độ ở trong thị trường Anh; tự tách khi hết là chư hầu (độc lập, trao trả).
- Làm theo Victoria 3; được thêm chi tiết cho hợp logic.
- Hiển thị gọn: các thanh thông báo là một dòng ngang dài.

## 3. Việc tiếp theo (theo thứ tự đề xuất)

1. **Đảng phái và nghị viện kiểu V3**: bỏ phiếu thông qua luật theo đảng/nhóm lợi ích trong nghị viện. Hiện có bầu cử và đảng cầm quyền (POL-03), chưa có biểu quyết luật.
2. **Nhu cầu dân cư chi tiết**: nhiều loại hàng tiêu dùng có thể thay thế nhau theo tầng lớp. Hiện mức sống dùng giỏ lương thực và vải.
3. **The Great Wave**: thiết kế tàu, soái hạm, mua bán tàu qua hiệp ước, ngoại giao pháo hạm.
4. **Các gói nội dung còn "chưa bắt đầu"** trong bảng đối chiếu: Voice of the People, Sphere of Influence, Colossus of the South, Pivot of Empire, National Awakening, Iberian Twilight, State and Revolution.
5. **Còn dở từ phiên này:**
   - Thuế hải quan của liên minh thuế quan đã về chủ thị trường; cần chạy dài để xem ngân sách các thành viên Zollverein.
   - Giao diện chưa có biểu tượng/ảnh cho cách mạng và nổi loạn.
   - Tên bang trong nhật ký dùng tên tiếng Anh từ dữ liệu.
   - Hiệu ứng thật của bang chưa sáp nhập (V3) chưa có, mới chỉ hiển thị.
   - Các thông số mới đều là giá trị thiết kế, chưa hiệu chỉnh theo dữ liệu, trừ phần bông.

## 4. Quy tắc rút ra trong phiên (nhớ giữ)

- **Không thêm số ngẫu nhiên vào luồng RNG chung** cho hệ thống mới. Dùng băm theo seed/tháng/vùng (mẫu: `revoltRoll`), để các kết quả ngẫu nhiên khác không bị lệch.
- **Thay đổi kinh tế toàn cầu phải chạy test hiệu chỉnh.** Đường giá dốc quá làm GDP Thanh lệch 10 % (test `econ-calibration-cg23-cg24`). Kiểm GDP 5 nước lớn trước khi chọn thông số.
- **Chạy dài 10–15 năm** (script trong scratchpad) cho mọi thay đổi kinh tế: lỗi trôi (bông Ấn) chỉ lộ ra sau vài năm.
- **Test không được nới vì tiện.** Nếu ý nghĩa test đổi do quyết định của owner, ghi lý do trong test và AI_HANDOFF. Mẫu: CG-22 đã bị nới rồi được khôi phục khi hiệu chỉnh đúng.
- **Thay `r.pop` ngoài pipeline dân số** thì chiếu dân số được làm lại cuối tháng (`refreshPopulationState`). Test gọi hệ thống trực tiếp phải tự gọi hàm này trước khi kiểm hợp đồng.
- **Test lưu/nạp không được tăng `st.tick` bằng tay** (lệch đồng hồ giờ); dùng game mới.
- **Cửa sổ chi tiết** (`details.open`) giữ trạng thái lúc mở; phần có nút bấm phải đọc trạng thái mới qua `useGame()` (mẫu: `LiveGoodDetail`).
- **Trình tự commit thay đổi engine:**
  1. `npx tsc --noEmit -p .`
  2. test nhắm đúng phần đổi
  3. bộ test đầy đủ (khoảng 18–20 phút, chạy nền; không sửa mã nguồn khi bộ test đang chạy)
  4. ghi `AI_HANDOFF.md`
  5. commit, push, đọc lại HEAD so với origin.
- **Môi trường mới cần:** `npm ci` rồi `npm run prepare-assets` (có `src/generated`, `public/generated`) trước khi chạy tsc/test.
- **Wiki Victoria 3** chặn đọc tự động; làm theo hiểu biết về cơ chế V3 và ghi rõ điều đó.

## 5. Lời nhắn mở phiên mới (owner dán vào)

> Đọc CLAUDE.md, docs/coordination/NEXT_SESSION_2026-12-01_VI.md và các mục 2026-11-30 trong docs/coordination/AI_HANDOFF.md.
> Branch: claude/cg72-phase-2-continue-9pzx7p. Kiểm tra HEAD khớp origin trước khi làm.
> Làm tiếp theo Victoria 3 theo mục 3, bắt đầu từ mục 3.1 (đảng phái và nghị viện).
> Mỗi phần có test và ảnh chụp kiểm tra. Chạy bộ test đầy đủ trước khi commit thay đổi engine. Ghi báo cáo vào AI_HANDOFF.md.
