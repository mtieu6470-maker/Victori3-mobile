# CG-154 — Kiểm toán hệ bầu cử và benchmark phiếu/ghế PARL-01b

Ngày: 2026-11-30  
Branch kiểm tra và bàn giao: claude/cg72-phase-2-continue-9pzx7p  
Phạm vi: src/engine/systems/parliament.ts, bảng ELECTORAL_HISTORY hiện có 52 khoảng dữ liệu.  
Phân loại: nghiên cứu và static review; không sửa engine, registry hoặc runtime data.

## 1. Kết luận

Bảng ELECTORAL_HISTORY chưa đủ chính xác để dùng làm dữ liệu hiệu chỉnh trực tiếp. Các khoảng thời gian đang gộp các quy tắc khác nhau, và mô hình hiện tại trộn lẫn ba trục độc lập:

1. Con đường chọn đại diện: trực tiếp, gián tiếp qua cử tri đoàn/hội đồng tỉnh, bổ nhiệm, kế thừa hoặc theo chức vụ.
2. Cách bỏ phiếu/phân ghế: plurality, runoff, block vote, SNTV, cumulative vote, list-majority, PR, preferential hoặc mixed.
3. Điều kiện cử tri: censitary, curial, universal male, universal hoặc hạn chế khác.

Giá trị curial hiện vừa bị dùng như phương pháp bầu cử, vừa được dùng để tăng trọng số một số nhóm. Đây là lỗi mô hình hóa: franchise và ballot phải là các thuộc tính riêng. Tương tự, two_round không thể đại diện cho bầu cử gián tiếp.

## 2. Lỗi và điều chỉnh trọng yếu

| Khu vực | Phát hiện | Điều chỉnh đề nghị |
|---|---|---|
| GBR | Trước 1885 có nhiều khu vực đa thành viên, block vote và ghế không tranh cử; Lords không thuần kế thừa | Không hiệu chỉnh FPTP bằng tổng phiếu/ghế quốc gia đơn giản; upper mixed |
| FRA | Giai đoạn 1871–1919 gộp list-majority, đơn danh hai vòng và PR; Thượng viện chỉ xuất hiện theo luật 1875 | Tách các mốc 1871, 1875, 1876, 1885, 1889, 1919 và 1928 |
| BEL | Luật PR ban hành 1899 nhưng lần áp dụng toàn quốc đầu tiên năm 1900 | Giữ mốc luật và năm bầu cử riêng; xác nhận đúng chamber trước khi dùng benchmark |
| PRU | Herrenhaus có thành viên kế thừa và bổ nhiệm | Upper mixed, không chỉ hereditary |
| GER | Bundesrat/Reichsrat là đại diện chính phủ bang; 1933–1936 không còn bầu cử cạnh tranh theo kiểu Weimar | Ghi appointed chỉ là proxy; tách 1933 thành single-party |
| SWE | 1800–1866 là Riksdag bốn đẳng cấp, không phải một viện hiện đại | Ghi rõ estate assembly; không hiểu upper null là thiếu dữ liệu |
| NOR | 1814–1905 là bầu cử đa số gián tiếp qua cử tri đoàn | Cần lower indirect; tách giai đoạn 1906–1921 |
| DEN / SWI | Landsting Đan Mạch và Council of States Thụy Sĩ có thành phần/quy tắc khác nhau theo thời kỳ hoặc bang | Nhãn quốc gia chỉ là proxy, cần dữ liệu hỗn hợp và địa phương |
| SAR | Vương quốc Sardinia kết thúc năm 1861 | Sửa end year thành 1861 |
| ITA | Các thay đổi 1882, 1891, 1919, 1924 và 1929 bị gộp trong một khoảng 1861–1919 hoặc nhãn FPTP | Tách danh sách đa thành viên, đơn danh, PR, majority bonus và single list |
| SPA | Thượng viện có thành viên theo chức vụ, bổ nhiệm, đồng tuyển và gián tiếp | Upper mixed; không dùng appointed cho toàn bộ |
| POR | Hiến pháp 1838 có Thượng viện được bầu trong khoảng 1838–1842 | Tách khỏi Chamber of Peers thời Charter |
| AUS | Registry ID AUS là Đế quốc Áo, không phải Australia | Tuyệt đối không gán dữ liệu Australia vào AUS |
| AUS (Áo) | Giai đoạn 1861–1907 che mất thay đổi curia năm 1873 và cải cách phổ thông nam giới năm 1907 | Tách 1861–1873, 1873–1907, 1907–1918 |
| JAP | House of Peers không thuần hereditary; Hạ viện chuyển từ đơn danh sang SNTV, rồi mixed năm 1994 | Upper mixed; tách 1947–1994 và 1994+ |
| BRA | Bầu cử Hạ viện Đế quốc phần lớn gián tiếp trước Saraiva Law 1881 | Tách 1824–1881 indirect và 1881+ direct |
| GRE | Thượng viện tồn tại 1844–1864 nhưng bảng hiện tại ghi upper null đến 1926 | Tách 1844–1864 và 1864–1927 đơn viện |
| RUS | Duma dùng cơ chế đa tầng curial; State Council gồm cả bổ nhiệm và đại diện được chọn | Upper mixed; ghi curial như franchise |
| TUR | Nghị viện Ottoman bị đình chỉ 1878–1908; Ankara có Đại Quốc hội đơn viện từ 1920 | Tách 1876–1878, 1908–1918 và 1920–1936 |
| MEX | Thượng viện bị bãi bỏ 1857–1874, tái lập năm 1874; thay đổi chọn thượng nghị sĩ sau 1917 | Tách các khoảng 1824–1836, 1836–1857, 1857–1874, 1874–1917 và 1917+ |
| ARG | Thượng viện được chọn bởi nghị viện tỉnh, không phải bầu trực tiếp | Upper indirect; cần tách cải cách Sáenz Peña 1912 |
| CHL | Thượng viện trước 1925 được chọn gián tiếp; cumulative vote xuất hiện ở Hạ viện năm 1874 | Tách 1833–1874, 1874–1925 và 1925+ |

Các mốc và nguồn theo từng dòng được lưu trong CSV history. Những trường hợp chưa có nguồn hoặc số trang truy cập được giữ nguyên là “chưa xác minh”.

## 3. Quốc gia và thực thể bổ sung

| Quốc gia | Kết quả | Điều kiện trước khi nhập runtime |
|---|---|---|
| Hungary | Có mã HUN nhưng registry mô tả nhà nước formable 1848–1849, không đại diện quốc hội Hungary sau Compromise 1867 | Sửa mô hình entity/niên đại và xác minh luật bầu cử 1867–1918 |
| Romania | Có mã ROM nhưng hiện là future/formable; luật 1866 dùng 4 college Hạ viện và 2 college Thượng viện; luật 1884 giảm college Hạ viện còn 3 | Bổ sung định danh/niên đại và xác minh giai đoạn 1917+ |
| Serbia | Có mã SER, là Ottoman subject năm 1836; có giai đoạn đơn viện và lưỡng viện 1901–1903 | Dữ liệu phải gắn đúng giai đoạn Serbia độc lập/subject, không mặc định 1836 đã có nghị viện độc lập |
| Australia | Chưa có mã phù hợp; AUS đang là Áo | Chỉ dùng mã nghiên cứu AUS_FED, chưa phải registry ID |
| New Zealand | Chưa có mã NZL | Cần bổ sung entity; Legislative Council được bổ nhiệm, Hạ viện được bầu |
| Peru | Chưa có mã PER | Cần bổ sung entity; đa số thế kỷ 19 bầu cử qua electoral colleges, direct voting từ 1896 |
| Colombia | Chưa có mã COL | Cần bổ sung entity; khoảng đầu kỳ gián tiếp, 1853 có direct voting, sau 1886 Thượng viện được chọn qua departmental assemblies |
| Uruguay | Có mã URU | Có thể dùng sau khi Claude xác nhận đúng phạm vi; Hiến pháp 1830 có Hạ viện trực tiếp và Thượng viện gián tiếp |
| Siam / Thailand | Có mã SIA | Hiến pháp 1932 lập Assembly đơn viện; nửa số thành viên được bổ nhiệm trong giai đoạn chuyển tiếp, đây không phải thượng viện |
| Republic of China | Không tìm thấy mã ROC; phương thức bầu cử hai viện năm 1913 chưa xác minh trong lượt này | Research-only; không thêm vào runtime |

## 4. Benchmark phiếu và ghế

File benchmark bao gồm 67 dòng dữ liệu (ngoài header), bao phủ các cuộc bầu cử/mốc được yêu cầu. Không phải tất cả đều có cả hai tỷ lệ phiếu và ghế. Những trường không có bằng chứng được để “chưa xác minh”; không suy ngược tỷ lệ phiếu từ tỷ lệ ghế.

Các kết quả hữu ích:

- Anh 1835: Whigs 40,7% phiếu ghi nhận và 44,98% ghế; Conservative 43,0% và 41,64%. Có 275 ghế uncontested; nhiều khu vực đa thành viên cho phép cử tri bỏ nhiều phiếu, nên số phiếu ứng viên không phải tỷ lệ cử tri độc nhất.
- Anh 1841: Conservative 51,7% phiếu và 55,78% ghế; có 335 ghế không tranh cử. Không thể suy ra hệ số FPTP phổ quát từ kết quả này.
- Anh 1868: Liberal 59,7% phiếu ghi nhận và 58,21% ghế; có 207 ghế uncontested.
- Anh 1906: chuỗi tổng hợp UK cho Liberal 49,0% phiếu và 59,70% ghế; cần lưu ý việc gộp Conservative/Liberal Unionist và phạm vi địa lý khác nhau giữa nguồn.
- Pháp 1837: nguồn tìm được có phân bổ ghế theo nhóm nhưng không có phiếu theo đảng; 1849 có số phiếu thứ cấp, xấp xỉ; 1877 có tổng số phiếu toàn quốc và phân bổ ghế nhưng không có phiếu theo nhóm. Không dùng các số chưa xác minh làm chuẩn hiệu chỉnh.
- Mỹ 1836–1837: Democratic 50,59% phiếu/52,89% ghế; Whig 46,87%/41,32%. Bầu cử diễn ra lệch ngày theo bang từ 1836 sang 1837.
- Mỹ 1860–1861: dữ liệu ghế ghi theo 180 thành viên sau secession và thiếu 1 ghế khi đối chiếu các nhóm trong bảng; không phải tổng ghế quốc gia trước nội chiến. Không dùng làm benchmark hiệu chỉnh thông thường.
- Bỉ 1900: nguồn Thượng viện Bỉ trích số liệu 48,4% phiếu/57% ghế cho Catholic, 24,5%/22% Liberal, 22,4%/20% Socialist và 3,0%/1% Daensist; cần xác nhận chính xác viện được mô tả trước khi đưa vào test.
- Đức 1871: National Liberals 30,1% phiếu/32,7% ghế; SPD 3,2%/0,5%. Đức 1912: SPD 34,8%/27,7%, Centre 16,4%/22,8%. District geography và vòng hai có tác động; seat share không phải hàm đơn điệu cố định của vote share.

## 5. Khuyến nghị kỹ thuật cho PARL-01c

Không nên coi exponent FPTP = 2 là quy luật lịch sử. Một mô hình đáng tin hơn phải tách:

- selection: direct, indirect, appointed, hereditary, ex_officio, mixed;
- ballot: plurality, runoff, SNTV, block_vote, cumulative, preferential, list_PR, list_majority, mixed, single_list;
- franchise: census, curial, universal_male, universal, restricted_other;
- district magnitude: single_member, multi_member, national_list, variable, unknown;
- upper house composition: hereditary, appointed, indirectly_elected, directly_elected, mixed, none.

Enum hiện tại chưa hỗ trợ lower indirect, preferential, list_majority, block_vote hoặc mixed; upper cũng chưa có mixed. Các giá trị CSV dùng để mô tả nghiên cứu và không thể import thẳng trước khi mở rộng type.

Đối với FPTP, cần mô phỏng phiếu theo khu vực bầu cử, quy mô mỗi khu vực, phân bố địa lý ủng hộ đảng, ghế uncontested và runoff. National vote share không cho biết một đảng thắng bao nhiêu khu vực. Tách party popular vote khỏi clout/IG support; chúng không phải cùng một dữ liệu.

## 6. Nguồn trọng yếu đã đối chiếu

- Assemblée nationale (Pháp), bảng niên biểu thay đổi hệ thống bầu cử: https://www.assemblee-nationale.fr/histoire/suffrage_universel/tab_synoptique.pdf
- Storting (Na Uy), lịch sử bầu cử gián tiếp 1814–1905: https://stortinget.no/no/Stortinget-og-demokratiet/Valg-og-konstituering/Stortingsvalg/historiske-valgordninger/
- AGERPRES (Romania), luật bầu cử 1866 và cải cách 1884: https://agerpres.ro/documentare/2021/07/22/anul-1866-in-istoria-romaniei-promulgarea-legii-electorale-pe-baze-cenzitare--755451
- Parliamentary Education Office (Australia), preferential voting năm 1918: https://peo.gov.au/understand-our-parliament/history-of-parliament/history-milestones/australian-parliament-history-timeline/events/first-election-using-preferential-voting
- Manatū Taonga và NZ Parliament, Constitution Act 1852 và Legislative Council bổ nhiệm: https://nzhistory.govt.nz/proclamation-of-1852-constitution-act ; https://www3.parliament.nz/en/visit-and-learn/history-and-buildings/evolution-of-parliament/legislative-council/
- German History in Documents and Images, hệ thống và kết quả Reichstag 1871/1912: https://germanhistorydocs.org/en/forging-an-empire-bismarckian-germany-1866-1890/elections-to-the-german-reichstag-1871-1890-a-statistical-overview ; https://germanhistorydocs.org/en/wilhelmine-germany-and-the-first-world-war-1890-1918/elections-to-the-reichstag-1890-1912
- Belgian Senate, lịch sử PR và so sánh 1900: https://www.senate.be/home/sections/geschiedenis_en_erfgoed/AES-SU/art-3_fr.pdf
- US Senate, 17th Amendment và bầu Thượng viện trực tiếp: https://www.senate.gov/about/origins-foundations/senate-and-constitution/17th-amendment.htm
- Serbia National Assembly, cơ quan lưỡng viện 1901–1903: https://www.parlament.gov.rs/national-assembly/the-assembly-1804-2025/octroyed-constitution-and-the-bicameral-people%E2%80%99s-representative-body-(1901-1903).2168.html
- Italy Camera dei Deputati, lịch sử các giai đoạn luật bầu cử: https://storia.camera.it/legislature
- Mexico Senate, lịch sử bãi bỏ/khôi phục Thượng viện: https://www.senado.gob.mx/64/sobre_el_senado/historia
- Uruguay Parliament, Constitution 1830: https://parlamento.gub.uy/documentosyleyes/constitucion
- Registraduría Nacional (Colombia), history of the vote: https://www.registraduria.gov.co/-Historia-del-voto-en-Colombia-.html
- Peruvian Congress, historical electoral system report: https://www2.congreso.gob.pe/sicr/cendocbib/con4_uibd.nsf/53C471964AFC5AA805258192005B5C8E/%24FILE/402_IT025_0910_sistema_electoral.pdf

## 7. Trạng thái bàn giao

| Hạng mục | Trạng thái |
|---|---|
| Đọc và audit bảng gốc 52 khoảng | Hoàn tất, static review |
| CSV history có source/page và các điểm chưa xác minh | Đã tạo |
| Các quốc gia còn thiếu và xung đột registry | Đã lập danh sách research; chưa sửa registry |
| Benchmark phiếu/ghế | Đã tạo; một số số liệu chỉ có ghế hoặc nguồn thứ cấp |
| Sửa engine / enum / runtime data | Không thực hiện |
| Build / test / mô phỏng / Android QA | Không chạy |

**Kết luận nghiệm thu:** CG-154 đã có bộ nghiên cứu bàn giao được; đánh dấu PARTIAL thay vì DONE vì một số dòng và benchmark chưa đủ nguồn, cùng với các ID/enum chưa sẵn sàng cho runtime. Claude nên ingest từng dòng được xác minh sau khi xử lý registry và enum; không nạp tự động các dòng chứa “chưa xác minh”.
