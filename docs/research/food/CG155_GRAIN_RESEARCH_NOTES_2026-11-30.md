# CG-155 — Sổ nghiên cứu lương thực 1830–1840 và nạn đói Ireland

Ngày audit: 2026-11-30  
Branch: `claude/cg72-phase-2-continue-9pzx7p`

## Tệp dữ liệu

- `CG155_GRAIN_OUTPUT_TRADE_AND_USE_1830_1840_2026-11-30.csv`: sản lượng, thương mại và sử dụng ngoài ăn uống; 12 cột, mỗi chỉ số là một dòng.
- `CG155_IRISH_POTATO_FAMINE_1845_1851_2026-11-30.csv`: niên biểu, sản lượng khoai tây, tử vong, di cư và phân bố vùng bị tác động.

## Kết luận có thể dùng để hiệu chỉnh

1. **Anh / England and Wales:** đồ thị Fairlie tái bản trong NBER cho phép đọc xấp xỉ sản lượng lúa mì năm 1836, khoảng 17.6 triệu imperial quarters. Đây là số đọc đồ thị, không phải ô số từ bảng thống kê; cần coi là prior có độ bất định cao. Bảng nghị viện Anh ghi gross grain imports vào England năm 1836 là 643,502 quarters; 408,217 quarters được entered for consumption và trong đó wheat entered là 32,264 quarters. Hai cột gross import và entered không giống nhau vì tồn tại bonded storage và re-export; **không có net trade** trong bảng này.
2. **Pháp:** Technical Bulletin 37 (USDA, 1928), Table 48 p.68 ghi wheat 1836 là 175,221 nghìn bushel; Table 56 p.76 ghi rye 81,005 nghìn bushel. Đây là chuỗi hồi cứu thứ cấp và đơn vị cần giữ nguyên.
3. **Hoa Kỳ:** Bảng USDA Table 2 dùng census 1840 (không phải năm 1836): wheat 84,823,272 bushels; barley 2,161,504; oats 123,071,341; rye 18,645,567; buckwheat 377,743; Indian corn 108,298,060; potatoes 10,248,521. Không nội suy ngược về 1836.
4. **Brazil:** census Müller 1836 trong bài Luna & Klein cho tỉnh São Paulo: maize 93,238 tấn; rice 7,982 tấn; beans 7,580 tấn; cassava flour 89,765 alqueires. Đây là dữ liệu tỉnh, không phải Brazil toàn quốc; không quy đổi alqueire khi chưa xác định chuẩn đo.
5. **Các bang Đức:** HISTAT xác nhận chuỗi A.1 riêng Prussia, Saxony, Bavaria và Württemberg, 1800–1860, đơn vị 1,000 tonnes grain equivalent; bản audit này chưa trích xuất được giá trị từng năm nên vẫn để `chưa xác minh`.
6. **Ireland:** CSO Appendix 6, Table 5 phục dựng sản lượng khoai tây 1844–1849: 14.862; 10.063; 2.999; 2.046; 3.077; 4.024 triệu long tons. 1845–1846 là ước tính hồi cứu, 1846 đặc biệt bất định; 1848 returns thiếu. Đây là khoai tây, không phải ngũ cốc.
7. **Cơ cấu dùng khoai tây Ireland trước nạn đói:** CSO dẫn P. M. A. Bourke (1959), tổng sản lượng ước khoảng 15 triệu tons: 47% human food, 33% animal feed, 13% seed, 2% exports, 5% waste/loss. Không chuyển những phần trăm này thành hệ số cho ngũ cốc.

## Các phần vẫn chưa xác minh

- Sản lượng quốc gia 1830–1840 cho Nga, Đế quốc Áo, Ấn Độ, Trung Quốc, Ottoman, Ai Cập, Tây Ban Nha, các nhà nước Ý; và sản lượng toàn quốc Brazil. Chưa tìm thấy bảng đủ khả năng đối chiếu với trang cụ thể trong phiên audit này.
- Net exports/imports của từng nước. Bảng England năm 1836 là gross imports/entered volumes, không đủ để tính net balance. Không suy ra xuất khẩu ròng chỉ từ một phía của cán cân.
- Tỷ lệ seed, feed và brewing/distilling theo nước. Collins ghi nhận dữ liệu trước Agricultural Census 1866 không đủ để có chỉ số sản lượng ngũ cốc quốc gia ổn định; malt/distilling statistics có ích nhưng barley/oats feed khó đo do đàn gia súc và khẩu phần biến động. Vì vậy mọi tỷ lệ còn lại được đánh `chưa xác minh`, không dùng một tỷ lệ toàn cầu.
- Sản lượng ngũ cốc cho Ireland không được thay bằng khoai tây; hai nhóm được tách rõ.

## Nạn đói khoai tây Ireland

- Thu 1845: blight xuất hiện; 60–70% vụ khoai tây lớn hơn bình thường vẫn sống sót.
- 1846: thất thu thảm khốc; ước tính mất khoảng 75% sản lượng.
- 1847: thiếu khoai tây giống sau hai mùa thất thu; Black '47 là năm chết chóc nhất.
- 1848: blight tái phát; 1849 ít nghiêm trọng hơn; 1850–52 còn ổ bệnh rải rác; khủng hoảng chính cơ bản kết thúc vào 1851.
- Ước tính tổng hợp: khoảng 1 triệu người chết vì đói và bệnh; khoảng 1 triệu người di cư do khủng hoảng (ước tính World Bank). Một số nguồn ghi hơn 1.8 triệu emigrants trong thập niên sau 1846 — phạm vi dài hơn, không đồng nhất để cộng/trộn.
- Dân số điều tra giảm khoảng 1.62 triệu giữa census 1841 và 1851; đây không phải số người chết, vì bao gồm di cư và ảnh hưởng nhân khẩu học, đồng thời census 1841 bị đánh giá là thiếu đếm.
- Connacht và Munster chịu tổn thất nặng nhất; Connacht chiếm khoảng 40.4% excess deaths theo ước tính Mokyr được RTE dẫn; Leinster 8.6%; Munster và Connacht cộng lại hơn hai phần ba. Các vùng/county được ghi nhận đặc biệt nặng gồm Mayo, Clare, Cork và Galway. Ulster phía bắc nhìn chung có mức giảm dân số thấp hơn, dù không đồng đều.

## Quy tắc sử dụng cho Victori3

- Không đưa các giá trị `chưa xác minh` vào simulation inputs.
- Không nội suy giữa England, Ireland, Scotland và Great Britain như thể cùng một vùng thống kê.
- Không gộp tonnes, long tons, bushels, quarters và alqueires nếu chưa xác định đúng hệ đo và hệ số quy đổi.
- Tách riêng potato crop và grain crop; nạn đói Ireland phải tác động qua potato availability, disease, prices, mortality và migration, không phải áp tỷ lệ giảm dân số tùy ý.
- Với các con số từ bảng hồi cứu hoặc đồ thị, lưu provenance và uncertainty vào data model. Nghiên cứu này không cấp quyền tái phân phối bảng/ấn phẩm có bản quyền hoặc nhúng nguyên bảng vào game; kiểm tra quyền sử dụng riêng trước khi đưa tài liệu gốc vào assets.

## Nguồn cốt lõi

- USDA, *Agricultural Survey of Europe: France*, Technical Bulletin 37 (1928), Tables 48 and 56.
- USDA/NASS, *The Story of U.S. Agricultural Estimates* (1969), Table 2.
- Luna & Klein, “Dinâmica da atividade agrícola até meados do século XIX”, *Revista USP* 132 (2022), p.30, Table 1.
- CSO Ireland, *Farming Since the Famine*, Appendix 6, Table 5; General Details, pre-Famine potato balance (underlying Bourke 1959).
- E. J. T. Collins, “Dietary Change and Cereal Consumption in Britain in the Nineteenth Century”, *Agricultural History Review*, pp.97–98 ff.
- The World Bank Economic Review 32(2) (2018), pp.460 ff., famine chronology.
- Ó Gráda, *The Great Hunger 1845–1850*; RTE's synthesis of 1851 census and Mokyr demographic estimates.

## Ghi chú về độ đầy đủ

CG-155 được bàn giao ở trạng thái nghiên cứu có kiểm soát: các số có thể trích xuất đều gắn nguồn và locator (trang/bảng/section); các chuỗi quốc gia hoặc tỷ lệ chưa đủ chứng cứ được giữ nguyên `chưa xác minh`. Đây không phải một bảng cân đối nông nghiệp toàn cầu hoàn chỉnh và không nên coi những ô trống là số 0.
