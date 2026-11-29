# Rà soát: còn thiếu gì, chỗ nào bất hợp lý (2026-11-29)

Claude rà soát sau loạt việc ngày 2026-11-29, dựa trên:
- chạy thử cả chiến dịch 1836–2026 (`tools/soak-campaign.ts`);
- bộ test đầy đủ;
- ảnh tham chiếu V3 do owner gửi.

Mức ưu tiên: **P1** làm trước, **P3** làm sau cùng.

## A. Bất hợp lý đã phát hiện (cần sửa)

1. **Số tàu phình to (P1).**
   - Ví dụ: năm 1914, Anh có khoảng 108.000 "tàu".
   - Nguyên nhân: AI đặt mục tiêu hải quân theo thu nhập, trong khi giá một tàu (`SHIP_COST`) cố định suốt 190 năm.
   - Ngay từ 1836, mục tiêu AI của Anh đã khoảng 7.000 trong khi hạm đội khởi đầu là 117. "Số tàu" thực chất là vốn đầu tư chia cho 150.000.
   - Con số này dùng trong nhiều chỗ: nhu cầu thép, sức mạnh quốc gia, ngưỡng sự kiện và AI. Đổi đơn vị là phải cân chỉnh lại toàn bộ.
   - **Đã làm (2026-11-29):** giao diện gọi đúng là "quy mô hạm đội", tức chỉ số theo vốn đầu tư, và hiện lớp tàu theo công nghệ.
   - **Đã xong (FLEET-01, 2026-11-29):** `navy.strength` nay là số tàu chiến chủ lực quy đổi. Giá tàu theo năm (`shipCost`, `src/engine/systems/fleet.ts`) từ 4,2 triệu (1836) đến 1,8 tỉ (2026). Chi hải quân bằng số tàu × giá; mục tiêu AI bằng thu nhập × tỉ lệ / giá.
     - Công thức cần độ lớn cũ (thép, sức mạnh quốc gia, so sánh chiến đấu) dùng "vốn tương đương" `strength × giá / 150.000`.
     - Kết quả Historical seed 1: Anh 337 tàu (1850), 492 (1914), 101 (2026); trước đây 3.852, 112.664 và 1,19 triệu.
     - Bảng giá là **hiệu chỉnh**, không phải số liệu có nguồn: neo sao cho Anh cỡ 250 tàu năm 1850 và khoảng 500 năm 1914. Các nước khác theo vốn họ đầu tư.
     - Tỉ lệ ngân sách hải quân của AI (30–40% thu nhập với Anh) vẫn giữ nguyên, cao hơn thực tế. Chưa chỉnh để không đổi cân bằng chung.
     - **Còn lại:** hạm đội theo lớp tàu (chủ lực, tuần dương, phóng lôi) thay cho một con số chung.
2. **Mô phỏng chậm dần (P1).**
   - Trên Node: 1,5 giây mỗi năm game (năm 1840), lên 5,6 giây (năm 2026). File lưu tăng từ 5 MB lên 10,5 MB.
   - Ở tốc độ 12 giờ/giây vẫn còn dư, nhưng trên điện thoại cần đo thật và tìm điểm nóng (profile).
   - **Đã làm (PERF-01):** profile ở năm 2000 cho thấy AI và xây dựng chiếm phần lớn thời gian. Đã thêm bộ nhớ đệm `techEffect` và chỉ mục dự án theo vùng. Kết quả: 442 → khoảng 225 ms mỗi tháng, trạng thái sau 12 tháng giống hệt từng bit. Vẫn cần đo trên điện thoại.
3. **AI không dùng các cơ chế mới (P2).**
   - Các cơ chế chỉ người chơi dùng được: sắc lệnh, thuế tiêu dùng, quân đoàn, nâng đỡ hoặc đàn áp nhóm lợi ích, chọn loại đơn vị.
   - Lý do chọn như vậy: giữ cân chỉnh Lịch sử.
   - Ở Sandbox, AI nên dùng các cơ chế này cho cân bằng.
4. **Phong trào chính trị và đặc điểm nhóm lợi ích chỉ tác động lên nước người chơi ở chế độ Lịch sử.** Có chủ đích, nhưng nên hiện chú thích rõ hơn trong giao diện.
   - **Đã có (kiểm tra lại 2026-11-29):** `Politics.tsx` đã ghi chú "Trong chế độ Lịch sử … chỉ …" cho cả phong trào lẫn đặc điểm nhóm lợi ích. Mục này đã xong.
5. **Chưa có quốc kỳ 1836 đã xác minh cho Việt Nam nhà Nguyễn** và một số nước khác (Sokoto, Ashanti, Khiva, Yemen...). Không bịa cờ; nếu cần, dùng huy hiệu do game tạo.

## B. Chức năng V3 còn thiếu (theo ảnh tham chiếu)

| Chủ đề | Hiện trạng | Ưu tiên |
|---|---|---|
| Quân đoàn di chuyển trên bản đồ, tổng hành dinh theo khu vực, gắn quân đoàn vào mặt trận | Có quân đoàn (FORM-01) nhưng chưa gắn vào mặt trận | P1 |
| Hạm đội riêng (chủ lực, tuần dương, phóng lôi), đoàn hộ tống, đổ bộ | Hải quân gộp; có đô đốc và hải chiến | P2 |
| Nhóm hành lang chính trị (lobby thân hoặc chống một nước) | Chưa có | P2 |
| Nhóm bị gạt ra lề, mời người cổ động gia nhập | Có người cổ động, chưa có lời mời | P2 |
| Sắc lệnh hoàng gia, đặc quyền hoàng đế (Nga) | Chưa có | P3 |
| Tuyến thương mại, trung tâm thương mại, đơn mua và bán | **Tuyến thương mại đã có (TRADE-01):** người chơi mở tuyến theo hàng và đối tác, cần tàu hộ tống và thẩm quyền. Còn thiếu trung tâm thương mại và đơn mua/bán | P2 |
| Hàng hóa thay thế, cảng, xưởng tàu (CG72 giai đoạn 2) | Có danh sách ứng viên ảnh; dữ liệu kinh tế chưa vào | P1 |
| Thẩm quyền từ thể chế và bộ máy quan lại | Thẩm quyền theo luật quyền lực, chính danh, ngân sách | P3 |
| Nhân vật: người thừa kế, đặc điểm, vai trò (thái tử) | Có lãnh đạo nhóm lợi ích và tướng; chưa có người thừa kế | P3 |
| Bản đồ theo hàng hóa (giá địa phương, sản xuất, tiêu thụ) | Có 4 lớp bản đồ mới (LENS-02) | P2 |

## C. Quy trình (tự nhận lỗi)

- Đợt cờ MEDIA-FLAG-02 và công nghệ MIL-04 đã làm hỏng 4 test. Lý do: chỉ chạy test liên quan rồi commit.
- Bộ test đầy đủ đã phát hiện; cả 4 lỗi đã sửa (commit `1506767`, `08cbfd7`).
- Từ nay: khi đổi dữ liệu nội dung hoặc công nghệ thì chạy thêm `content` và `tech-catalogue` trước khi commit.
