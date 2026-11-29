# CG152 — Số tàu chiến theo lớp: 1836–2026 và danh mục ảnh Commons

**Bản nghiên cứu:** 1.0  
**Ngày:** 29-11-2026  
**Yêu cầu:** MSG-152 trên `AI_MESSAGE_BOARD.md`, commit `a0c1c03`  
**Đối tượng:** dữ liệu tham khảo để hiệu chỉnh `fleet.ts` và thiết kế fleet composition.

---

## 1. Kết luận điều hành

Đã thu được dữ liệu có nguồn cho các nhóm sau:

- **1836:** Nga — bảng hồi cứu của báo cáo Hải quân Hoa Kỳ năm 1846 nêu rõ riêng hạm đội Kronstadt năm 1836: 27 tàu chiến tuyến, 12 frigates, 4 sloops, 6 brigs và 10 floating batteries. Không cộng 17 tàu chiến tuyến Hắc Hải vào năm 1836 vì nguồn không ghi mốc năm đó cho nhóm này.
- **1860:** Anh 58, Pháp 37, Nga 8, Ottoman 4 **tàu chiến tuyến có máy hơi nước**. Nguồn ghi rõ chỉ tính ships-of-the-line đã lắp động cơ hơi nước; không phải tổng số tàu chiến tuyến buồm.
- **1914:** Anh, Đức (bảng học thuật, tháng 8-1914); Pháp (bảng strength tháng 8-1914); Nhật (fleet 1914); Mỹ (snapshot chính thức 12-1914).
- **1930:** Mỹ.
- **1945:** Mỹ (V-J Day 14-08-1945) và Nhật (9-08-1945).
- **1980:** Mỹ (30-09-1980) và Liên Xô (nguồn NATO, nhóm tàu mặt nước tổng hợp và tàu ngầm).
- **2026:** Mỹ, Nga, Nhật, Türkiye, Pháp, Ý, Anh, Đức theo báo cáo EURONAVAL/Flottes de Combat, ngày 01-01-2026.

Không tìm thấy nguồn đủ chuẩn để điền đầy 9 cường quốc × 9 mốc. Đặc biệt **1880** chưa có snapshot cùng phương pháp đếm; **1900** chỉ có dữ liệu Mỹ chính xác trong bộ đã tìm thấy. Không lấy số liệu 1870/1885/1904 thay cho 1880/1900. Các ô không có số đếm nằm trống có chủ đích.

## 2. Quy tắc chuẩn hóa dữ liệu

1. Một hàng CSV là một loại tàu/nhóm tàu tại một ngày chụp cụ thể; không tính tổng hoặc suy ra hàng thiếu.
2. `requested_year` là mốc yêu cầu; `snapshot_date` là ngày/niên điểm nguồn thực sự đếm. Nếu không trùng, không được gọi là số đúng năm.
3. `measurement_scope` phân biệt tàu đang phục vụ/biên chế, tàu có trong fleet inventory, tàu bao gồm reduced commission/reserve, hoặc nhóm gộp.
4. `uncertainty` phản ánh nguồn và cách đếm, không phải sai số thống kê đã đo.
5. `subset_of` dùng để cảnh báo một nhóm là tập con của một nhóm rộng hơn. Ví dụ 25 Soviet missile cruisers được báo cáo riêng, không cộng lần nữa vào nhóm 125 cruisers/destroyers/missile destroyers/frigates.
6. Hàng 2026 của Türkiye là proxy hiện đại cho vị trí địa lý Ottoman, không phải chuỗi lịch sử Ottoman–Türkiye được nối thẳng.
7. Không so sánh trực tiếp con số 2026 với bảng 1914 nếu một bảng bao gồm tàu phụ trợ/patrol/mine warfare còn bảng kia chỉ có warships chính.

## 3. Các snapshot quan trọng và cách diễn giải

### 3.1. Nga — 1836

Báo cáo Hải quân Hoa Kỳ gửi Thượng viện ngày 03-03-1846 nêu rõ hạm đội tại Kronstadt năm 1836 gồm 27 sail of the line, 12 frigates, 4 sloops 24–28 guns, 6 brigs 18 guns và 10 floating batteries; ngoài ra còn gunboats và craft nhỏ. Cùng đoạn đó nói hạm đội hiện tại tại thời điểm báo cáo đã là 30 ships-of-the-line ở Baltic, còn 17 ships-of-the-line ở Black Sea được nói riêng mà không khẳng định là số năm 1836. Vì thế file chỉ ghi số Kronstadt có ngày 1836; không cộng nhóm Black Sea thành 44. [H01]

Báo cáo năm 1846 cũng công khai cảnh báo rằng Bộ Hải quân Hoa Kỳ không có dữ liệu chính thức về hải quân nước ngoài và đã yêu cầu hội đồng sĩ quan tổng hợp từ tài liệu sẵn có. Vì vậy nguồn có giá trị đương thời nhưng bất định cao hơn một naval register chính thức của Nga. [H01]

### 3.2. Bốn nước — 1860

Phụ lục A của luận văn Emir Yener, *Iron Ships and Iron Men: Naval Modernization in Ottoman Empire, Russia, China and Japan 1830–1905*, bảng “Wooden Battlefleets 1815–1860”, trang in 169, cho biết số ships-of-the-line năm 1860: Britain 58, France 37, Russia 8, Ottoman Empire 4. Chú thích ngay dưới bảng ghi chỉ những tàu chiến tuyến đã lắp máy hơi nước mới được tính ở ước lượng 1860. Vì thế phải lưu category là `steam_fitted_ship_of_the_line`; không chuyển thành `total_battleship_count`. [H02]

### 3.3. Anh và Đức — tháng 8 năm 1914

Bài nghiên cứu học thuật của Paolo Pizzolo đăng trên *Italian Political Science Review* (bảng 2, trang 306) so sánh Royal Navy và Kaiserliche Marine tháng 8-1914. Tách riêng số đang có với số đang đóng: Anh có 22 dreadnoughts, 9 battlecruisers, 40 pre-dreadnoughts; Đức có 15, 4 và 22 tương ứng. Số đang đóng (Anh 13 dreadnoughts và 1 battlecruiser; Đức 5 dreadnoughts và 3 battlecruisers) không được cộng vào số đang phục vụ. Bảng có cả cruiser, destroyer, torpedo boat và submarine. Tác giả dẫn Halpern (1994), *A Naval History of World War I*. [H03]

### 3.4. Pháp và Nhật — năm 1914

Naval-History.net cung cấp bảng French warship strength tháng 8-1914 với phân nhóm dreadnought, semi-dreadnought, pre-dreadnought, coast-defence ship, armored/protected cruiser, seaplane carrier, destroyer và submarine. Đây là nguồn thứ cấp chuyên sử hải quân, độ tin cậy trung bình; không đánh đồng với bảng quân số chính thức của Pháp nếu chưa đối chiếu. [H04]

NZ History liệt kê Fleet của Nhật năm 1914: 2 dreadnought battleships, 16 pre-dreadnoughts, 6 battlecruisers, 9 cruisers, 15 light cruisers, 54 destroyers và 18 submarines. Snapshot không cho ngày trong năm, vì vậy ghi `1914 (date unspecified)`. [H05]

### 3.5. Hoa Kỳ — 1900, 1914, 1930, 1945, 1980

U.S. Navy History công bố bảng Ship Force Levels 1886–present, tổng hợp từ Navy Directory, Annual Reports of the Secretary of the Navy, NAVCOMPT, 5-Year Program tables và Naval Vessel Register. Trang lưu ý các active totals hiện đại có thể bao gồm Naval Reserve Force, Naval Fleet Auxiliary Force và Military Sealift Command support ships; riêng `surface warfare ship totals` không gồm submarine, mine warfare, patrol hay auxiliaries. [H06]

- 12-1900: 8 battleships, 13 cruisers, 5 monitors, 18 torpedo boats, 1 submarine; destroyers chưa có trong lực lượng, trang ghi chiếc destroyer đầu tiên vào phục vụ năm 1902.
- 12-1914: 34 battleships, 28 cruisers, 3 monitors, 50 destroyers, 19 torpedo boats, 36 submarines.
- 01-07-1930: 16 battleships (bảng ghi 2 reduced commission; nếu chỉ lấy không-RC thì 14), 3 fleet carriers, 20 cruisers, 103 destroyers và 81 submarines.
- 14-08-1945 (V-J Day): 23 battleships, 28 fleet carriers, 71 escort carriers, 72 cruisers, 377 destroyers, 361 frigates và 232 submarines.
- 30-09-1980: 13 carriers, 26 cruisers, 94 destroyers, 71 frigates, 82 submarines, 40 SSBNS; không có battleships đang phục vụ. Bảng tách `SUBMARINES` và `SSBNS`; không tự gộp hai hàng nếu không xác định đúng taxonomy.

### 3.6. Nhật — 09-08-1945

Bảng 22 trong bản dịch lịch sử Liên Xô *History of World War II, Volume 11: The Defeat of Militaristic Japan*, bản dịch JPRS phát hành 21-04-1981, cho snapshot ngày 09-08-1945: 3 aircraft carriers, 1 battleship, 3 cruisers, 44 destroyers, 58 submarines; tổng 109 tàu theo năm lớp được liệt kê. Đây là nguồn thứ cấp, bảng trích dẫn Fukui và một nghiên cứu tác chiến hải quân Nhật; nên gắn uncertainty mức trung bình. [H07]

### 3.7. Liên Xô — 1980

Báo cáo NATO *Some Soviet and Warsaw Pact Military Facts and Figures*, revised July 1980, đưa số liệu: 125 “Cruisers, Destroyers, Missile Destroyers & Frigates”; 25 “Missile Cruisers” là nhóm nhỏ được nêu riêng; 310 attack submarines (ghi chú gồm 120 reserve); 70 cruise missile submarines; 90 ballistic missile submarines. Tài liệu cũng nêu 300 principal surface combatants down to frigates and reserves — một phạm vi rộng hơn/khác nhóm 125 nên không cộng hai số. [H08]

Do đây là ước tính tình báo-quốc phòng và nhóm tàu gộp, không tách 125 thành cruiser/destroyer hoặc 310 thành SS/SSN nếu không có nguồn khác.

### 3.8. 2026 — 8 hải quân hiện đại

`World Defense Shipbuilding 2026` do EURONAVAL/GICAN với dữ liệu Flottes de Combat công bố; các bảng trang 64–65 thống kê tàu chiến trên 200 tấn, loại trừ coast guard và auxiliary, đang phục vụ ngày 01-01-2026. Tàu đang bảo trì hoặc tạm thời dock vẫn được tính; các cột gồm aircraft carrier, assault helicopter carrier, strategic submarine, attack submarine, large/small combat, offshore/coastal patrol, mine warfare và amphibious. [H09]

Dữ liệu trong CSV ghi đầy đủ các cột có giá trị cho United States, Russia, Japan, Türkiye, France, Italy, United Kingdom và Germany. Blank trong bản gốc là không có giá trị được hiển thị; không tự đổi thành số 0. Austria không có hàng trong bảng; coverage matrix ghi “not listed”, không gán 0.

Bảng EURONAVAL là nguồn phù hợp để so sánh cùng một snapshot 2026, nhưng category `large combat` và `small combat` không tương đương một-một với cruiser/destroyer. Không dùng chúng để suy số lượng từng lớp nếu chưa có danh sách hull-by-hull.

---

## 4. Coverage matrix — kết quả đối chiếu với 9 mốc được yêu cầu

File `data/naval_coverage_matrix.csv` có 81 tổ hợp. Quy tắc:

- `EXACT`: có nguồn và mốc ngày trùng năm yêu cầu.
- `PARTIAL`: có ít nhất một category đúng mốc, nhưng không đủ tất cả class được yêu cầu.
- `PROXY`: có số liệu quốc gia hiện đại khác tên chính thể (Türkiye cho Ottoman) hoặc quốc gia tiền nhiệm (USSR cho Nga, có ghi rõ).
- `NOT_FOUND`: chưa có nguồn đúng mốc phù hợp trong lượt nghiên cứu.
- `NOT_LISTED`: bảng hiện đại không liệt kê nước; không đồng nghĩa với lực lượng bằng 0.

Những hàng `NOT_FOUND` là yêu cầu tiếp tục nghiên cứu, không phải khoảng trống có thể điền bằng phép nội suy. Số liệu cận năm như 1870/1885/Jan 1904 từ H02 chỉ để ở nguồn ngữ cảnh, không thay cho 1880/1900.

## 5. Cách dùng dữ liệu cho `fleet.ts`

1. Fit calibration theo **class family + era + country**, không fit một annual shipCost duy nhất từ tổng số tàu ở mọi class.
2. Không dùng `grand_total` để hiệu chỉnh `navy.strength` nếu tổng có amphibious/minesweeper/patrol hoặc auxiliary khác nhau giữa các nguồn.
3. Tách số tàu đang phục vụ, đang đóng, reduced commission, reserve, mothballed và total inventory.
4. Mốc 1914 phải giữ category chi tiết (dreadnought/pre-dreadnought/battlecruiser/cruiser/destroyer/torpedo boat/submarine). Không gộp tất cả thành battleship.
5. Với 2026, dùng số lượng carrier, strategic/attack submarine và các nhóm combat-vessel theo đúng taxonomy nguồn. Muốn có cruiser/destroyer count riêng cần tìm database hull-level khác.
6. Các giá trị trong `fleet.ts` hiện tại là calibration nội bộ (được comment rõ là không có nguồn); data trong gói này mới là **evidence anchors**, không tự động chứng minh đúng mức giá/chi phí theo năm.

---

# 6. ẢNH MINH HỌA COMMONS — GRAIN / COAL / ARMS

Danh mục đầy đủ ở `data/commons_image_candidates.csv`. Mỗi mục gồm 3 file; ưu tiên ảnh hiện vật/tranh/tư liệu thực, không dùng AI. Đường link là trang Commons, không phải URL binary, để Claude mở trang, chọn Original file và lấy metadata cập nhật.

### Grain / wheat

1. **`File:Wild and cultivated grain (OAW).png`** — Henry Noel Humphreys (1810–1879), in *Once a Week*, Vol. 7, p.263, 30-08-1862. Commons gắn Public Domain Mark 1.0 và PD theo term life+100 years or fewer. Đây là ảnh so sánh grain hoang dại với wheat trồng. Ưu tiên cao. [I02]
2. **`File:Wheat Harvest JH508.jpg`** — Vincent van Gogh, tác phẩm ghi 04-04-1884; Commons đánh dấu PD vì tác giả mất năm 1890, theo term life+100 hoặc ngắn hơn. File khá nhỏ (685×423), dùng preview/ảnh minh họa, không nên là texture lớn. [I03]
3. **`File:Wheat (OAW).png`** — hình minh họa giống lúa mì mới trong *Once a Week*, Vol. 9, p.333, 12-09-1863; họa sĩ không xác định, chữ ký có vẻ “J. Dalkins”. Commons chỉ chứng minh PD tại Hoa Kỳ theo mốc xuất bản trước 01-01-1931; cần kiểm tra quyền ở các thị trường khác trước khi phân phối quốc tế. [I01]

### Coal

1. **`File:Coal mines LCCN98514750.jpg`** — Frances Benjamin Johnston, cyanotype, 1891, Pennsylvania/Shenandoah. LOC ghi “No known restrictions on publication”; Commons gắn PD theo term life+70 years or fewer. Tư liệu ảnh thật, ưu tiên cao. [I05]
2. **`File:COAL MINE.jpg`** — ảnh của John Thomson (1837–1921), đề ngày “before 1898”, nguồn Beinecke Rare Book & Manuscript Library (Yale). Commons ghi PD ở các nước có term life+70 hoặc ngắn hơn; lưu ý có một số ngoại lệ quốc gia thời hạn dài hơn. [I06]
3. **`File:Coal mining.jpg`** — tranh/khắc “Pitmen Hewing the Coal”, đăng *The Graphic*, 28-01-1871, ký tên M.W.R. Commons đánh dấu PD theo life+100 years or fewer. Tên tác giả đầy đủ chưa chắc chắn; giữ credit theo tên trang hiển thị cho tới khi xác minh được initials. [I04]

### Arms / weapons

1. **`File:Infanteriegewehr 1863.jpg`** — ảnh do Sandstein tự chụp năm 2007 tại Swiss Marksmanship Museum; mô tả súng trường percussion service rifle của quân đội Thụy Sĩ cuối thế kỷ XIX. Người chụp công bố Public Domain worldwide. [I09]
2. **`File:1860 Henry Rifle.JPG`** — ảnh hiện vật Henry Rifle No.4771 thời Civil War; tác giả Hmaag phát hành CC BY-SA 3.0 (và GFDL 1.2+). Khi sử dụng cần credit và tuân thủ share-alike đối với tác phẩm phái sinh. [I08]
3. **`File:Artillery men LCCN2004660095.jpg`** — bản vẽ bằng bút chì trên giấy xanh của Alfred R. Waud (1828–1891), năm 1860; LOC ghi “No known restrictions on publication”. Commons lưu ý LOC tag không tự quyết định copyright tag; trang gắn PD theo term life+100 years or fewer. Cần giữ lại credit và trạng thái license chính xác từ API khi ingest. [I07]

### Cổng kiểm tra bắt buộc trước khi thêm ảnh vào game

- Đọc trang Commons mới nhất, không dựa riêng vào CSV/metadata lưu trong gói.
- Xác nhận canonical title, uploader/author, source, date, description và `license_short_name`/license template.
- Kiểm tra file có bị gắn `disputed`, `possibly incorrect`, `no source`, `fictional`, `proposed` hoặc cảnh báo quyền khác không.
- Lấy Original file URL từ trang hoặc Commons API; không tự tạo URL `upload.wikimedia.org` bằng cách thay dấu cách.
- Download binary, kiểm tra MIME/dimensions, lưu SHA-256, attribution và license text cạnh asset.
- Các file grain/coal/arms là minh họa tư liệu; không hàm ý đây là hình ảnh đúng của một mặt hàng/súng cụ thể được sản xuất trong mọi quốc gia năm 1836.

---

## 7. Sổ nguồn

Các nguồn lịch sử và Commons nằm trong `SOURCES.md`. CSV là bảng chuẩn hóa dùng để máy đọc; các điểm bất định nằm trong `notes` và được diễn giải ở tài liệu này.
