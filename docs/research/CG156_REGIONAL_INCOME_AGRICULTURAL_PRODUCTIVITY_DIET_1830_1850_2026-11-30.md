# CG-156 — Thu nhập vùng, năng suất lao động nông nghiệp và khẩu phần 1830–1850

- Ngày nghiên cứu: 2026-11-30
- Branch: `claude/cg72-phase-2-continue-9pzx7p`
- Phạm vi: mốc gần 1830–1850; ưu tiên 1840/1850. Không nội suy các vùng hoặc năm thiếu dữ liệu.
- Trạng thái: **bản nghiên cứu có kiểm soát nguồn; chưa đủ độ phủ để dùng làm hệ số runtime toàn cầu**.

## 0. Kết luận kiểm toán CG-155 — Hoa Kỳ 1840

Đã sửa ba dòng trong `docs/research/food/CG155_GRAIN_OUTPUT_TRADE_AND_USE_1830_1840_2026-11-30.csv`:

| Crop, Census 1840 | Giá trị dùng | Nguồn xác nhận và trang |
|---|---:|---|
| Indian corn | 377,531,875 bushels | *Abstract of the Seventh Census* (1850), mục “Maize”, printed p. 62 |
| Potatoes (all sorts) | 108,298,060 bushels | *Abstract of the Seventh Census* (1850), mục “Sweet Potato” (đoạn nói rõ potatoes of all sorts), printed p. 74 |
| Buckwheat | 7,291,743 bushels | *Agriculture of the United States in 1860*, Introduction, “Buckwheat”, printed p. lxii; đoạn này nêu rõ tổng sản lượng năm 1840 |

**Sai lệch NASS:** USDA/NASS, *The Story of U.S. Agricultural Estimates*, Table 2, cột “Census 1840” (printed p. 11) ghi buckwheat 377,743; Indian corn 108,298,060; potatoes 10,248,521. Số 108,298,060 chính là số khoai tây được *Abstract of the Seventh Census* nêu ở p. 74, nhưng trong NASS Table 2 lại nằm ở hàng Indian corn; 10,248,521 ở hàng potatoes cũng không khớp bản Census. Buckwheat 377,743 cũng không khớp Census 1860 p. lxii, vốn tái dẫn 7,291,743 cho năm 1840. Đây là dấu hiệu lỗi bố trí/chép bảng trong Table 2, nhưng không khẳng định chính xác cơ chế lỗi. **Không nhầm với Table 1 NASS, printed p. 8:** bảng đó được đề rõ là “Agricultural statistics, as estimated for 1841”; tổng potatoes 113,183,619 ở đó là ước tính Patent Office cho 1841, không phải số Census 1840. Vì vậy CSV dùng các số Census 1840 có nguồn xác nhận và ghi rõ Table 2 NASS không khớp.

## 1. Thu nhập/GDP đầu người theo vùng so với bình quân quốc gia

### 1.1 Hoa Kỳ — chỉ số thu nhập vùng, 1840

Easterlin, “Interregional Differences in Per Capita Income, Population, and Total Income, 1840–1950”, Appendix Table D-2, printed p. 137. Chỉ số đã được tác giả chuẩn hóa với trung bình toàn quốc = 100; đây là personal income per capita, năm 1840 được ngoại suy từ tổng thu nhập (ghi chú của chính tác giả).

| Vùng Census | Chỉ số, Mỹ = 100 |
|---|---:|
| New England | 132 |
| Middle Atlantic | 136 |
| East North Central | 67 |
| West North Central | 75 |
| South Atlantic | 70 |
| East South Central | 73 |
| West South Central | 144 |

**Diễn giải:** không gộp thành một con số “North” và “South” vì cần trọng số dân số/định nghĩa vùng thống nhất. West South Central cao bất thường trong ước lượng 1840; giữ nguyên dữ liệu gốc, không tự làm phẳng. Không có Mountain/Pacific trong bảng 1840.

### 1.2 Ireland — bốn tỉnh, 1836 Poor Law Commission evidence

Bảng “Personal income of the Irish poor (per person)” được dẫn lại trong luận văn *Microfinance Institutions in Nineteenth-Century Ireland*, printed p. 76, dẫn Joel Mokyr, *Why Ireland Starved*, 2nd ed., Table 2.1, p. 10. Đơn vị: £/người; tổng thu nhập của **người nghèo** được tái dựng từ tiền công, khoai tây và lợn; không phải GDP bình quân đầu người toàn tỉnh.

| Tỉnh | Tổng £/người | Chỉ số so với Ireland = 100 |
|---|---:|---:|
| Ulster | 4.19 | 100.0 |
| Leinster | 4.51 | 107.6 |
| Munster | 4.20 | 100.2 |
| Connaught | 3.69 | 88.1 |
| Ireland | 4.19 | 100.0 |

Tính chỉ số = tổng tỉnh / 4.19 × 100. Đây là phép chuẩn hóa trực tiếp từ cùng một bảng, không phải ước lượng GDP mới.

**Ireland so với Anh/Great Britain:** Clark, “The Continuing Problem of Poverty: Welfare after the Industrial Revolution”, ECN 110B, Spring 2005, ch. 7, printed p. 26, mô tả mức lương Ireland năm 1846 chỉ khoảng một nửa Britain. Dùng đây như **proxy tiền lương quốc gia**, không gộp với bảng thu nhập người nghèo của Mokyr và không gắn nhãn GDP. Nguồn không cung cấp chỉ số GDP đầu người so sánh trực tiếp bốn tỉnh Ireland với England.

### 1.3 Ý — vùng tiền thống nhất, benchmark 1850

Federico et al., “Italy’s Long-Term Economic Performance: GDP Estimates from 1300 to 1861”, Table 2, printed p. 14. GDP đầu người tính bằng 1990 Geary–Khamis dollars. Bài báo nói rõ không có đồng tiền chung trước 1861; đây là benchmark PPP vùng, không phải số liệu thống kê đương thời. Chỉ số dưới đây được tính = GDP vùng / GDP Italy (1,134) × 100.

| Vùng (phân loại địa lý) | GDP/người 1990 GK$ | Chỉ số Italy = 100 |
|---|---:|---:|
| Piemonte (Bắc) | 1,460 | 128.7 |
| Liguria (Bắc) | 1,979 | 174.5 |
| Lombardia (Bắc) | 1,588 | 140.0 |
| Veneto (Đông Bắc) | 1,337 | 117.9 |
| Emilia (Bắc) | 1,071 | 94.4 |
| Toscana (Trung) | 1,347 | 118.8 |
| Lazio (Trung) | 1,191 | 105.0 |
| Campania (Nam) | 818 | 72.1 |
| Puglia (Nam) | 593 | 52.3 |
| Sicilia (Nam) | 819 | 72.2 |
| Sardegna (đảo) | 665 | 58.6 |
| Italy | 1,134 | 100.0 |

Không tính chỉ số tổng hợp Bắc/Nam vì bảng này không cung cấp trọng số dân số vùng ngay trong Table 2; không lấy trung bình số học các vùng để giả làm GDP macro-region. Phạm vi 11 vùng là bản giản lược NUTS2: Piemonte gồm Valle d’Aosta; Veneto gồm Friuli-Venezia Giulia; Lazio gồm Marche và Umbria; Campania gồm Abruzzo và Molise; Puglia gồm Basilicata và Calabria; Trentino-Alto Adige bị loại do khác ranh giới 1911 (Table 2 note, p. 14).

### 1.4 Pháp — proxy tiền công vùng, 1852 (ngoài mốc 1850 hai năm)

Chanut, Heffer, Mairesse & Postel-Vinay, “Les disparités de salaires en France au XIXe siècle”, *Histoire & Mesure* 10(3–4), printed p. 385, footnote 5: lương ngày của lao động nông nghiệp nam không được bao ăn năm 1852 là Île-de-France 1.99 franc và Bretagne 0.84 franc; tỷ số 2.37 lần (bài viết làm tròn 2.4). Đây là wage proxy vùng, không phải GDP/người và năm 1852 nằm ngoài cửa sổ chính. Nguồn mô tả chênh lệch đã tồn tại trước đó, nhưng không cho con số 1840 tương ứng trong đoạn này.

- Paris/Île-de-France: 1.99 franc/ngày.
- Bretagne (proxy Tây): 0.84 franc/ngày.
- Tỷ số Île-de-France/Bretagne: 2.37.

**Paris, miền Bắc và Tây Nam theo GDP/người 1840:** chưa xác minh. Không thay thế bằng tiền công 1852 hoặc chỉ số năm 1864/1882.

### 1.5 Phổ/Đức — vùng năm 1849, benchmark GDP

Daniel Ziblatt, *Structuring the State*, Table 3.1 “Per Capita GDP, German Regions, 1849”, printed p. 36. Đơn vị: Reichsmark (RM) đầu người. Bảng là các vùng/nhà nước Đức, không phải bảng chỉ gồm tỉnh Phổ; các tỷ số dưới đây chỉ so với Rhineland = 100 để đọc chênh lệch vùng, **không phải chỉ số bình quân quốc gia**.

| Vùng trong bảng | GDP/người RM | So với Rhineland = 100 |
|---|---:|---:|
| Posen | 384.3 | 61.9 |
| Pommern | 457.7 | 73.7 |
| Silesia | 497.6 | 80.2 |
| Brandenburg (Berlin) | 679.8 | 109.5 |
| Westfalen | 517.2 | 83.3 |
| Rheinland | 620.8 | 100.0 |

Ziblatt cũng ghi ở phần diễn giải rằng các khu vực Cologne/Aachen thuộc Rhineland và Arnsberg/Düsseldorf thuộc Westphalia có thu nhập đầu người xấp xỉ **120% bình quân Đức** năm 1849 (printed p. 36). Đây là các khu vực được chọn, không phải toàn bộ hai tỉnh. **Ostpreußen/East Prussia riêng biệt:** chưa xác minh trong bảng; không gán Posen hoặc Pommern thành East Prussia. Cần chuỗi cấp Regierungsbezirk/Kreis để hoàn tất.

### 1.6 Tây Ban Nha

GDP/thu nhập đầu người theo vùng khoảng 1830–1850: **chưa xác minh**. Không đưa chỉ số tài sản chịu thuế hoặc cơ sở đánh thuế vào thay thế GDP/thu nhập.

## 2. Đất canh tác hoặc sản lượng trên mỗi lao động nông nghiệp

| Nước | Kết quả trong cửa sổ 1830–1850 | Nguồn/trang và giới hạn |
|---|---|---|
| Mỹ, Census 1840 | 3,719,951 người trong nhóm nghề nghiệp nông nghiệp; ngô 377,531,875 bushels ⇒ khoảng **101.5 bushels ngô/người được phân loại nông nghiệp** (phép chia) | *Bulletin of the Department of Labor*, No. 11, Vol. II (1897), printed p. 394, bảng “Persons Engaged in Gainful Occupations, by Selected Classes, 1840”; sản lượng ngô được Census 1850 tái xác nhận, printed p. 62. Đây là nhóm nghề nghiệp rộng của Census 1840, không phải FTE hiện đại; nguồn p. 394 cảnh báo cách phân loại năm 1840 không đồng nhất. Chỉ là sản lượng một cây trồng, gross output; không đại diện tổng lương thực và không trừ giống/thức ăn. |
| Anh/Great Britain | 8 acres đất trên mỗi cư dân nông thôn năm 1840 | Clark (2005), printed p. 27. Mẫu số là **cư dân nông thôn**, không phải lao động nông nghiệp; chỉ dùng làm proxy đất/người. |
| Ireland | 3 acres đất trên mỗi cư dân nông thôn năm 1840 | Clark (2005), printed p. 27. Cùng giới hạn mẫu số như Great Britain. |
| Trung Quốc | 1.15 tỷ shih mou đất canh tác năm 1840; không có số lao động nông nghiệp cùng định nghĩa để chia | Ma et al., “Agricultural Output and Economic Development in China, 1840–1912”, printed p. 10, dẫn Shi (1989) và Zhang (1991). Không chuyển thành acres/lao động. |
| Pháp | chưa xác minh | Chưa có đồng thời diện tích canh tác và số lao động nông nghiệp cùng năm/định nghĩa. |
| Phổ | chưa xác minh | Bảng GDP vùng 1849 không cung cấp mẫu số lao động nông nghiệp tương thích. |
| Nga | chưa xác minh | Có chuỗi diện tích canh tác 1802 và 1860s, nhưng thiếu mẫu số lao động nông nghiệp tương thích trong cùng nguồn. |
| Ấn Độ | chưa xác minh | Chưa tìm được số liệu toàn Ấn Độ khoảng 1840 có cả cultivated area và agricultural labour force theo định nghĩa nhất quán. |

**Không dùng 8/3 acres per rural person làm acres per agricultural worker.** Không chuyển sản lượng bushel sang calorie hoặc tấn grain-equivalent nếu chưa xác định trọng lượng bushel theo crop và phần giống/feed.

## 3. Tỷ lệ calo từ khoai tây và ngô

| Khu vực / mốc | Calo từ khoai tây | Calo từ ngô | Nguồn và cách hiểu |
|---|---:|---:|---|
| Ireland, 1840–45 | **71.6%** tổng calo từ sản xuất lương thực nội địa (2,770 / 3,870 kcal/người/ngày) | chưa xác minh | Clark (2005), Table 3, printed p. 28. Đây là food availability/production reconstruction, không phải khảo sát ăn uống cá nhân. Không dùng 2,770 / 3,120 làm tỷ lệ khẩu phần vì 3,120 là tổng net availability sau khi trừ/ cộng nhập khẩu ròng, không có phân bổ nhập khẩu theo mặt hàng. |
| Mỹ, crop year 1839 | **6.3%** tổng calo net supply (161 / 2,539 kcal/người/ngày) | **35.2%** tổng calo net supply (894 / 2,539 kcal/người/ngày) | Gallman & Wallis (1992), Table 2 Panel B, printed p. 8. Net of seed/feed allowances, exports and milling wastes; đây là supply-equivalent, không phải khảo sát khẩu phần thực ăn. |
| Mexico, đầu thế kỷ XIX | chưa xác minh | chưa xác minh tỷ lệ calo | Coatsworth, “Producción de alimentos durante el Porfiriato”, Cuadro V.6, printed p. 122: ước lượng sản lượng ngô quốc gia 133 kg/người năm 1800; dữ liệu tiêu thụ Mexico City 1834–38 là 83.8 kg/người. Không có tổng calo khẩu phần cùng mẫu số để tính tỷ lệ; 133 kg là sản lượng/người, không phải calorie share. |
| Bắc Ý / polenta, 1830–50 | chưa xác minh | chưa xác minh tỷ lệ calo | Chưa tìm được khảo sát khẩu phần 1830–50 có đủ tổng calo và lượng polenta. Không dùng bare-bones basket 1861–1913 làm khẩu phần quan sát năm 1840. |

## 4. Quy tắc sử dụng trong game/data pipeline

1. Chỉ số vùng có mẫu số khác nhau phải giữ nguyên nhãn: GDP/người, personal income, income of the poor, daily wage, taxable wealth không được trộn.
2. Chỉ số có thể so sánh trực tiếp với bình quân quốc gia: Easterlin (Mỹ), Ireland provinces (chỉ trong nhóm income of the poor), và Italy (tỷ lệ vùng/national estimate trong Table 2). Pháp và Phổ ở đây chỉ có so sánh vùng-vùng; không giả làm national index.
3. Năng suất lao động nông nghiệp: chỉ có proxy một cây trồng cho Mỹ. Không tự sinh hệ số productivity cho Anh, Ireland, Pháp, Phổ, Nga, Trung Quốc hoặc Ấn Độ.
4. Calorie share: Mỹ và Ireland có thể dùng làm benchmark supply-side với caveat. Mexico và Bắc Ý vẫn `chưa xác minh`.
5. Không thay ô `chưa xác minh` bằng 0, không nội suy tuyến tính, và không dùng các proxy khác định nghĩa làm hệ số cân bằng lương thực.

## 5. Nguồn tham khảo có locator

1. USDA/NASS, *The Story of U.S. Agricultural Estimates*, Table 2, printed p. 11 (được giữ lại để ghi nhận xung đột nguồn): https://www.nass.usda.gov/About_NASS/pdf/The%20Story%20of%20U.S.%20Agricultural%20Estimates.pdf
2. U.S. Census, *Abstract of the Seventh Census* (1850), “Maize”, p. 62; “Sweet Potato” (đoạn tổng potatoes of all sorts), p. 74: https://www2.census.gov/library/publications/decennial/1850/1850-abstract.pdf
3. U.S. Census, *Agriculture of the United States in 1860*, Introduction, “Buckwheat”, p. lxii: https://www.nass.usda.gov/AgCensus/archive/files/1860b-03.pdf
4. Easterlin, “Interregional Differences in Per Capita Income, Population, and Total Income, 1840–1950”, Appendix Table D-2, p. 137: https://www.nber.org/system/files/chapters/c2475/c2475.pdf
5. Joel Mokyr, *Why Ireland Starved*, 2nd ed., Table 2.1, p. 10; reproduced in *Microfinance Institutions in Nineteenth-Century Ireland*, p. 76: https://core.ac.uk/download/pdf/297011962.pdf
6. Gregory Clark, “The Continuing Problem of Poverty: Welfare after the Industrial Revolution”, ECN 110B, Spring 2005, ch. 7, pp. 26–28: https://www.econ.ucdavis.edu/faculty/gclark/ecn110b/readings/chapter7-2005.pdf
7. Federico et al., “Italy’s Long-Term Economic Performance: GDP Estimates from 1300 to 1861”, Table 2, p. 14: https://iris.santannapisa.it/retrieve/b4fbbe56-04a7-4cb1-8b53-122b0d4e6a52/Italy%20GDP%201300-1861%20EHR.pdf
8. Chanut, Heffer, Mairesse & Postel-Vinay, “Les disparités de salaires en France au XIXe siècle”, *Histoire & Mesure* 10(3–4), p. 385: https://www.persee.fr/doc/hism_0982-1783_1995_num_10_3_1562
9. Daniel Ziblatt, *Structuring the State*, Table 3.1, p. 36: https://www.academia.edu/7920521/Structuring_the_State_The_Formation_of_Italy_and_Germany_and_the_Puzzle_of_Federalism
10. Gallman & Wallis, “Introduction to American Economic Growth and Standards of Living before the Civil War”, Table 2 Panel B, p. 8: https://www.nber.org/system/files/chapters/c8006/c8006.pdf
11. Ma, de Jong & Chu, “Living Standards in China between 1840 and 1912”, p. 10: https://www.rug.nl/ggdc/html_publications/memorandum/gd147.pdf
12. John H. Coatsworth, “Producción de alimentos durante el Porfiriato”, Cuadro V.6, p. 122, in *La economía mexicana: siglos XIX y XX*: https://archivohistoriaeconomicamexico.com/uploads/MarichalHistEcoSXIX-XXl.pdf
13. U.S. Bureau of Labor, *Bulletin of the Department of Labor*, No. 11, Vol. II (July 1897), p. 394: https://fraser.stlouisfed.org/files/docs/publications/bls/bls_v02_0011_1897.pdf

## 6. Hạn chế còn mở

- Thu nhập/GDP vùng: England/Ireland comparable national GDP benchmark; Spain regions; France 1840 GDP regional; East Prussia proper; population-weighted macro North/South Italy.
- Năng suất nông nghiệp theo lao động: England, Ireland, France, Prussia, Russia, China, India. Cần census/land-use sources có cùng định nghĩa workforce.
- Calorie shares: Mexico national diet; North Italy polenta. Cần denominator calorie basket cùng thời kỳ.
- Các giá trị ở trên là nghiên cứu và benchmark, không phải lệnh cập nhật engine. Chỉ các hàng có cùng đơn vị, cùng mẫu số và đủ nguồn mới được đưa vào cân bằng mô phỏng.
