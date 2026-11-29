# GÓI BÀN GIAO CLAUDE — MSG-152 + MSG-153

**Dự án:** Victori3 Mobile  
**Ngày chốt nghiên cứu:** 29-11-2026  
**Nguồn yêu cầu:** `docs/coordination/AI_MESSAGE_BOARD.md`, commit `a0c1c03`  
**Đối tượng nhận:** Claude

## Nội dung gói

1. `CG153_VICTORIA3_TRADE_NAVY_MECHANICS_VI.md` — tài liệu nghiên cứu cơ chế Victoria 3: thương mại trước/sau 1.9, shipping/convoys và thay đổi 1.13, hải quân, lớp tàu, công nghệ, nhiệm vụ và đối chiếu `SHIP_CLASSES`.
2. `CG152_NAVAL_COUNTS_1836_2026_VI.md` — phương pháp, nguồn và kết luận về số tàu theo lớp tại các mốc được yêu cầu.
3. `data/naval_counts_by_class.csv` — dữ liệu dạng dài; mỗi hàng là một số đếm gắn với ngày chụp, phạm vi và nguồn.
4. `data/naval_coverage_matrix.csv` — ma trận 9 cường quốc × 9 mốc, cho biết chỗ nào có số liệu đúng năm, có proxy hay chưa tìm thấy.
5. `data/commons_image_candidates.csv` — 9 ứng viên Commons, mỗi loại hàng có 3 lựa chọn, có tác giả/ngày/license/điểm cần kiểm tra.
6. `data/ship_classes_mapping.csv` — đối chiếu 10 lớp hiện tại trong Victori3 với nhóm vai trò và loại tàu V3.
7. `SOURCES.md` — sổ nguồn, phiên bản/ngày, phạm vi và mức độ tin cậy.

## Cách đọc dữ liệu và các giới hạn quan trọng

- Không nội suy số lượng tàu giữa các năm, không chuyển số liệu 1870/1885/1904 thành số của 1880/1900.
- Các hàng `1860` trong bảng Anh/Pháp/Nga/Ottoman là **tàu chiến tuyến có máy hơi nước**, theo chú thích nguồn; không phải tổng số mọi tàu chiến tuyến.
- Một số báo cáo đếm tàu đang phục vụ, một số tính cả tàu ở trạng thái dự bị/giảm biên chế hoặc đang đóng. Trường `measurement_scope`, `readiness_status` và `notes` ghi rõ cách hiểu.
- Bảng 2026 của EURONAVAL/Flottes de Combat chỉ thống kê tàu chiến trên 200 tấn, đang biên chế ngày 01-01-2026, loại trừ tuần duyên và tàu phụ trợ; nhóm `large combat`/`small combat` là nhóm tổng hợp, không được tự tách thành cruiser/destroyer.
- Hàng `Türkiye` năm 2026 chỉ là **proxy hiện đại về địa lý**, tuyệt đối không được coi là số liệu của Ottoman Empire.
- Trống trong CSV có nghĩa là **không có số đếm phù hợp đã xác minh**, không có nghĩa là 0.
- Ảnh Commons chỉ là danh mục ứng viên và liên kết trang file; ZIP **không chứa binary ảnh**. Claude cần tải Original file từ trang Commons, xác minh lại API/license/title/author và lưu SHA-256 của từng asset trước khi ingest.
- Tài liệu mô tả cơ chế V3 bằng lời riêng, không sao chép bảng số/hình ảnh/văn bản dài của Paradox. Số liệu hải quân lịch sử là nguồn tham khảo riêng, không phải số liệu của V3.

## Điểm cần Claude quyết định/tích hợp

1. Dùng `naval_counts_by_class.csv` làm historical calibration input sau khi chọn đúng class mapping; không chuyển thẳng các nhóm tổng hợp thành từng lớp nhỏ.
2. Giữ `navy.strength` là số tàu quy đổi chỉ khi xác định được rõ loại tàu được tính trong `strength`; tàu vận tải, tuần duyên, tàu quét mìn và tàu đổ bộ không nên tự động tính bằng 1 capital-ship equivalent.
3. Với trade routes hiện tại của Victori3, xem phần khuyến nghị trong CG153: route-level/openness, market-clearing, logistics và tariff phải độc lập với cơ chế V3 cũ; không bê nguyên thiết kế pre-1.9 sau khi game đã chuyển sang World Market.
4. Trong hải quân, tách **hạng tàu công nghệ** khỏi **vai trò tác chiến**. Có thể giữ 10 ID đang có làm tiến trình thời đại nhưng cần role tags để hỗ trợ screen/escort, raiding, blockade, carrier strike, submarine warfare, amphibious transport và logistics.

## Tình trạng nghiệm thu gói

- Bao gồm cả hai yêu cầu MSG-152 và MSG-153.
- Các kết luận có liên kết nguồn và ghi rõ version/date/page/table khi nguồn thể hiện được.
- Các ô dữ liệu chưa có nguồn phù hợp được để trống trong CSV và giải thích trong coverage matrix.
- Không tuyên bố rằng ảnh đã được tải hoặc license đã được Claude kiểm lại qua API.
