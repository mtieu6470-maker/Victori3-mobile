# Yêu cầu gói tài liệu và ảnh cho Claude (2026-11-28)

Owner sẽ chuyển yêu cầu này cho ChatGPT. Mỗi gói là **một file .zip** (đặt tên dưới đây), kèm `README_VI.md` và `MANIFEST.csv`. Gửi lần lượt từng gói khi xong, không cần chờ đủ tất cả.

## Quy tắc chung (bắt buộc)
1. **Tài liệu cơ chế:** chỉ mô tả cơ chế bằng lời văn riêng. Nguồn hợp lệ: dev diary công khai của Paradox, wiki cộng đồng, sách sử. Mỗi mục ghi URL nguồn. Không chép nguyên văn dài, không chép số liệu nội bộ trong file game.
2. **Ảnh tham chiếu giao diện:**
   - Được dùng **ảnh chụp thật** của Victoria 3 từ dev diary hoặc trang chính thức của Paradox, hoặc Steam.
   - Ảnh chỉ để Claude xem bố cục và **không đưa vào game**.
   - Mỗi ảnh ghi URL gốc và ngày.
   - **Không** dùng ảnh do AI tự vẽ thay cho ảnh chụp: ảnh tự vẽ không cho biết game thật trông thế nào.
3. **Ảnh dùng trong game:**
   - Chỉ dùng ảnh phạm vi công cộng hoặc CC0, ví dụ Wikimedia Commons hay Library of Congress.
   - Chỉ cần gửi **tên file trên Commons** hoặc mã item của LoC; công cụ của Claude tự kiểm tra giấy phép và tải về.
   - Ưu tiên ảnh trước năm 1931. Nếu sau 1931 thì trang Commons phải có thêm mẫu PD ở Mỹ.
4. **Dữ liệu máy đọc:** dùng CSV hoặc JSON UTF-8. Mã nước phải có trong `historical_data/political_entities/registry.json`; mã công nghệ phải có trong danh sách công nghệ hiện có (xem phụ lục).
5. Chỗ nào chưa chắc thì ghi rõ "chưa xác minh". Không bịa tên file, nguồn hay con số.

## Gói 1 — `CG72_buildings_goods.zip` (ưu tiên cao nhất)
- `buildings.csv`: khoảng 50 công trình kiểu V3.
  - Cột: `id, ten_vi, ten_en, nhom (nong_nghiep|chan_nuoi|khai_khoang|cong_nghiep_nhe|cong_nghiep_nang|ha_tang|chinh_quyen|quan_su|do_thi), dau_vao (hàng:tỉ lệ định tính), dau_ra, lao_dong_chinh (tầng lớp), cong_nghe_mo_khoa, nam_xuat_hien_lich_su, ghi_chu`.
- `production_methods.csv`: mỗi công trình có 2–4 phương pháp sản xuất theo thời kỳ, ví dụ nông trại: thủ công → phân bón → máy kéo.
  - Cột: `building, id, ten_vi, cong_nghe, dau_vao_them, nang_suat_tuong_doi, lao_dong_tuong_doi`.
- `goods.csv`: khoảng 50 loại hàng.
  - Cột: `id, ten_vi, ten_en, loai (thiet_yeu|xa_xi|cong_nghiep|quan_su|dich_vu), gia_goc_tuong_doi, ai_tieu_dung (tầng lớp), thay_the_duoc_boi`.
- `MECHANICS_VI.md`: chuỗi cung ứng chính (than → thép → máy móc → đường sắt…), và hàng nào là nhu cầu của dân.
- **Ảnh tham chiếu:** 5–10 ảnh chụp thật bảng Building, Production Methods và Market của V3, kèm URL.
- **Ảnh trong game:** mỗi công trình và mỗi hàng hóa một ứng viên Commons (tranh khắc hoặc ảnh trước 1931), dạng `buildings_selection.json`, `goods_selection.json` theo định dạng `historical_data/assets/illustration_sources/story_selection.json`.

## Gói 2 — `CG69_laws_1836.zip`
- `start_laws_1836.csv`: luật khởi đầu năm 1836 có nguồn, cho khoảng 60 nước lớn và vừa, ở 11 nhóm luật mới.
  - Các nhóm: `taxation, internal_security, policing, bureaucracy, citizenship, migration, colonization, welfare, health, women, children`.
  - Giá trị hợp lệ: xem `src/engine/lawsExtended.ts` (`EXT_LAWS`).
  - Cột: `country_id, nhom, gia_tri, nguon_url, do_tin_cay (A|B|C), ghi_chu`.
- `law_dates.csv`: năm lịch sử các nước lớn đổi các luật này, ví dụ lương hưu Đức 1889, cấm lao động trẻ em Anh 1833/1878. Cột như trên, thêm `nam`.

## Gói 3 — `CG73_military.zip`
- `fronts_navy_VI.md`: mặt trận (hình thành, tiến lùi, chỉ huy), hải quân (hạm đội, đô đốc, chặn đường biển, đổ bộ), và huy động (chi phí, thời gian). Mô tả cơ chế kiểu V3 kèm URL dev diary.
- `unit_types.csv`: binh chủng và tàu theo thời kỳ.
  - Cột: `id, ten_vi, loai (bo_binh|phao_binh|ky_binh|tau), cong_nghe, nam, suc_tan_cong_tuong_doi, suc_phong_thu_tuong_doi, hang_tieu_thu (vũ khí, đạn, nhiên liệu)`.
- `generals_1836_1914.csv`: khoảng 100 tướng và đô đốc lịch sử nổi bật.
  - Cột: `country_id, ten, nam_sinh, nam_mat, cap_bac_cao_nhat, dac_diem_goi_y, nguon_url`.
- **Ảnh tham chiếu:** ảnh chụp thật bảng Front, Battle, Army và Peace deal của V3, kèm URL.
- **Ảnh trong game:** chân dung tướng (Commons, trước 1931) và tranh binh chủng.

## Gói 4 — `CG75_politics.zip`
- `movements_agitators_VI.md`: phong trào chính trị (hình thành, sức mạnh, đòi luật gì, nổi dậy) và agitator (vai trò, đặc điểm, lưu đày).
- `agitators_historical.csv`: khoảng 80 nhân vật chính trị lịch sử 1836–1950.
  - Cột: `country_id, ten, nam_sinh, nam_mat, he_tu_tuong` (một trong: `royalist, traditionalist, conservative, liberal, market_liberal, protectionist, republican, abolitionist, slaver, nationalist, jingoist, pacifist, reformer, agrarian, theocrat, socialist, communist, anarchist, feminist, fascist`), `nhom_loi_ich, vai_tro, nguon_url`.
- `parties_by_country.csv`: đảng phái lịch sử chính của khoảng 20 nước lớn.
  - Cột: `country_id, ten_dang, nam_lap, nam_giai_the, ho_dang` (một trong: `conservative, liberal, agrarian, radical, social_democrat, communist, nationalist, fascist, religious`), `nguon_url`.
- **Ảnh trong game:** chân dung các nhân vật trên (Commons).

## Gói 5 — `CG74_blocs_institutions.zip`
- `bloc_principles_VI.md`: toàn bộ nguyên tắc khối quyền lực của V3 theo bản sắc, mỗi cấp I–III làm gì (lời văn riêng, kèm URL). Đối chiếu với 21 nguyên tắc đã có trong `src/engine/systems/powerBlocs.ts`, ghi rõ cái nào **chưa có**.
- `institutions_VI.md`: thể chế kiểu V3 (giáo dục, y tế, cảnh sát, an sinh, nội vụ, thuộc địa): mức đầu tư 1–5, chi phí, hiệu ứng mỗi mức.
- **Ảnh tham chiếu:** ảnh chụp thật bảng Power Bloc và Institutions.

## Gói 6 — `CG76_reference_screens.zip` (tham chiếu thị giác)
- 40–80 **ảnh chụp thật** các màn hình chính của V3 bản 1.5 trở lên: bản đồ, thanh trên cùng, outliner, cửa sổ vùng, thị trường, công trình, chính trị, luật, ngoại giao, khủng hoảng, chiến tranh, mặt trận, nhật ký, sự kiện.
- `MANIFEST.csv`: `file, man_hinh, url_goc, ngay, phien_ban_game_neu_biet`.
- Chỉ để Claude tham khảo bố cục; **không** đưa vào APK.

## Phụ lục — mã công nghệ hiện có
Xem `src/generated/db.json` › `technologies`, hoặc danh sách trong tin MSG-144. Nếu cần công nghệ chưa có, ghi vào cột `cong_nghe_de_xuat` kèm năm và nguồn; Claude sẽ quyết định có thêm hay không.

## Cách gửi
Owner tải các file .zip lên phiên của Claude. Claude giải nén vào thư mục tạm, đọc README và MANIFEST, rồi nhập vào game qua công cụ có kiểm tra giấy phép. Nhập xong, Claude trả lời trên bảng tin.
