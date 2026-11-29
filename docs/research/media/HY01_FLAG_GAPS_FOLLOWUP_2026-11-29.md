# HY-01 follow-up — cờ còn thiếu cho mốc 1836

**Ngày:** 2026-11-29  
**Branch:** `claude/cg72-phase-2-continue-9pzx7p`  
**Mục tiêu:** rà soát các chính thể trong ảnh yêu cầu, tìm tên file Wikimedia Commons cụ thể, xác định đúng loại hiện vật, khoảng hiệu lực và giấy phép; tuyệt đối không dựng một quốc kỳ không có chứng cứ.

## Kết luận điều hành

Không phải mọi chính thể năm 1836 đều có một quốc kỳ thống nhất theo khái niệm nhà nước-dân tộc hiện đại. Một số nơi dùng cờ chiến dịch, hiệu kỳ quân chủ, cờ của từng chỉ huy hoặc biểu trưng địa phương. Vì vậy, báo cáo phân biệt bốn kết quả:

- **Ứng viên đúng kỳ:** Commons có file và khoảng năm khớp 1836; vẫn cần importer kiểm tra lại file và attribution.
- **Tư liệu lịch sử, không phải quốc kỳ chuẩn hóa:** hiện vật hoặc bản khắc cho thấy banner/standard nhưng không đủ để khẳng định một mẫu national flag thống nhất.
- **Không tìm thấy file đã xác minh:** không được bịa tên file hay tự chọn một mẫu cờ hiện đại.
- **Loại:** Commons hoặc nguồn lịch sử nói rõ file là giả định/hư cấu, hoặc file thuộc thời kỳ/chính thể khác.

Danh sách máy đọc được và URL chính xác nằm trong `HY01_FLAG_GAPS_FOLLOWUP_2026-11-29.csv`. Tài liệu này bổ sung cho master `HY01_FLAGS_ARMS_1836_v2.csv`, không thay thế các dòng lịch sử đã có.

## Kết quả theo từng chính thể

### Việt Nam nhà Nguyễn — VNM

**Chưa tìm thấy quốc kỳ 1836 được chứng thực.** Không sử dụng file `Royal Flag of Vietnam (1802–1885).svg`: trang Commons hiện đặt tên mô tả là “Fictional imperial standard attributed to the Nguyễn Dynasty” và gắn cảnh báo fictitious/proposed/unofficial.

Có một hiện vật khác: `Flag of the Nguyễn Dynasty Army (Musée de l'Armée, Paris; simplified version).svg`. Commons mô tả đây là cờ quân đội Nguyễn bị quân Pháp thu giữ năm **1885**, giấy phép **CC BY-SA 4.0**. Đây là cờ quân sự của năm 1885, không phải bằng chứng về quốc kỳ năm 1836. Đưa nó vào mục tài sản quân sự giai đoạn 1885 nếu cần, không được backdate.

### Ba Tư nhà Qajar — PRS

File cụ thể: `Drapeau et etendard persans 1797-1848.jpg`, trang Commons ghi niên đại bản khắc **1825**, nguồn gốc là Gaspard Drouville, *Voyage en Perse, fait en 1812 et 1813* (1825), tập II, tr.118.

Đây là tư liệu về **nhiều lá cờ/tiêu chuẩn Ba Tư**, không chứng minh có một mẫu quốc kỳ Qajar thống nhất. Giấy phép trang Commons ghi **public domain tại Iran (PD-Iran)**; không được tự suy ra giấy phép public domain trên toàn cầu hoặc tại mọi thị trường phân phối. Chỉ giữ làm historical reference. Encyclopaedia Iranica cũng mô tả các dạng biểu trưng/cờ khác nhau thời Qajar, gồm sư tử-mặt trời, banner đỏ và tiêu chuẩn màu khác.

File `Mohammad Shah Qajar Flag.svg` là bản dựng lại của người tải lên, trang file không xác lập niên đại sử dụng đủ chặt cho năm 1836. Không dùng nó làm quốc kỳ 1836 đã xác minh.

### Vương quốc Sardegna — SAR

Có hai biến thể cần giữ tách riêng:

1. `State Flag and War Ensign of the Kingdom of Sardinia (1816-1848).svg` — Commons ghi khoảng **1816–1848**, người tải lên FDRMRZUSA công bố **PD-self worldwide**. Tuy nhiên, trang Commons có ghi chú tranh luận tên gọi: mẫu này có thể đại diện cho các lãnh địa Savoy nói chung hơn là riêng đảo/Vương quốc Sardinia. Giữ chú thích thận trọng; không mô tả quá mức.
2. `Civil Flag and Civil Ensign of the Kingdom of Sardinia (1816-1848).svg` — khoảng **1816–1848**, trang Commons ghi **PD-self** và **PD-ineligible/simple geometry**. Đây là cờ dân sự/hiệu kỳ dân sự; không thay thế cờ nhà nước hoặc cờ chiến tranh.

### Phổ — PRU

Tên file Commons có giấy phép rõ ở cấp chính file: `Flag of Prussia (1803).gif`, kích thước **304 × 217**, tác giả Jaume Ollé, giấy phép **CC BY-SA 3.0 Unported** và đồng thời có GFDL 1.2-or-later. Trang mô tả ghi là cờ Phổ từ năm 1803 và liên kết bản vector `Flag of the Kingdom of Prussia (1803-1892).svg`.

Dùng đúng giấy phép của file GIF này; không áp dụng một điều khoản permission riêng của bản vector sang GIF, hoặc ngược lại. Ảnh GIF có độ phân giải thấp; nếu dùng vector, cần kiểm tra lại trang file vector và điều khoản riêng của nó.

### Zulu — ZUL

**Không có file quốc kỳ Zulu năm 1836 được xác minh trong lượt này.** File `Flag of Zulu.png` có giấy phép CC BY-SA 4.0 nhưng chính trang Commons gắn nhãn **fictitious, proposed, or unofficial** và ngày 11/04/1905. License không làm cho tuyên bố lịch sử thành đúng. Loại file này, không đưa vào game.

### Hawaii — HAW

File `Flag of Hawaii (1816).svg`, trang Commons mô tả khoảng **1816–1845**, ghi Louis Choris là người quan sát mẫu cờ và uploader Great Brightstar công bố **PD-self**. Khoảng thời gian bao trùm 1836. Đây là bản dựng vector hiện đại dựa vào các nguồn vexillology, không phải file ảnh gốc do Louis Choris tạo; giữ confidence trung bình và yêu cầu review nguồn hình trước khi phát hành.

### Sokoto — SOK

**Không tìm thấy quốc kỳ 1836 thống nhất có thể xác minh.** Nghiên cứu của Murray Last ghi các đoàn viễn chinh mang cờ; cờ có thể do người đứng đầu chiến dịch nhận riêng. Lá cờ sớm nhất tác giả nói đã thấy được cho là khoảng **1853**, là vải trắng có chữ Ả Rập. Điều này không chứng minh một national flag chuẩn hóa được sử dụng năm 1836.

File Commons `Flag of the Sokoto Caliphate.svg` bị cảnh báo thiếu nguồn quan trọng và có thể là original research. Không dùng.

### Ethiopia — ETH

**Không xác minh được quốc kỳ Ethiopia cho năm 1836.** File `Flag of Ethiopia (1875–1881).svg` vừa muộn hơn mốc game, vừa được chính Commons cảnh báo là **highly speculative** và không nên đưa vào bài về Ethiopian Empire nếu không ghi rõ tính suy đoán. Không dùng làm cờ lịch sử.

### Afghanistan — AFG

File `Flag of Afghanistan (1826–1880).svg`, trang Commons mô tả là national standard của Tiểu vương quốc từ thời Dost Mohammad Khan tới Mohammad Ayub Khan; trang ghi mốc **1826**, uploader AfghanTsakhtan phát hành theo **CC0 1.0**. Khoảng thời gian bao trùm 1836. Do đây là bản dựng hiện đại và cần đối chiếu thêm hình thái cụ thể, giữ confidence trung bình dù license của file rõ.

### Yemen — YEM

**Không tìm thấy file cờ được xác minh cho Zaydi Imamate năm 1836.** Nguồn tổng hợp đã kiểm tra không ghi nhận cờ của Imamate trong giai đoạn 897–1839; cờ đỏ shahada được ghi cho Imamate thế kỷ 20. File `Flag of Yemen 1918.svg` là cờ của chính thể Yemen từ 1918, không phải cờ của Imamate 1836. Không thay thế bằng một nền xanh không nguồn.

### Bolivia — BOL và Liên bang Peru–Bolivia — PBC

File `Greater Flag of Bolivia (1831-1851).svg` là bản vector của cờ **Bandera Mayor**, do Felipe Fidelis Tobias dựng lại, giấy phép **CC BY-SA 4.0**. File tham chiếu lịch sử liên quan là `Bandera Mayor de Bolivia (1831).png`; trang Commons mô tả ngày **05/04/1831**, khi Andrés de Santa Cruz tuyên thệ với cờ ba dải ngang vàng-đỏ-xanh lá, và ghi public domain.

Cần xử lý đúng biến động chính trị: từ **28/10/1836**, Bolivia trở thành một thành viên của Peru-Bolivian Confederation. Hiệp ước năm 1837 Điều 36 nói mỗi nước cộng hòa giữ quốc huy và cờ riêng trong lãnh thổ nội bộ; Điều 37 mô tả cờ liên bang riêng, nền đỏ punzó với quốc huy ba nước quấn vòng nguyệt quế. Vì vậy:
- Giữ cờ Bandera Mayor là cờ của Bolivia/nhà nước thành viên.
- Tạo mục riêng **PBC** cho cờ liên bang; không gán cờ liên bang thành quốc kỳ của Bolivia.
- File Commons `Flag of the Peru-Bolivian Confederation.svg` chỉ là bản dựng lại CC BY-SA 2.5, trang file có dấu hiệu yếu về nguồn/tác giả. Hiệp ước là nguồn cho mô tả bằng văn bản, nhưng không xác minh được hình vẽ Commons đó là bản dựng lịch sử chuẩn. Chỉ giữ candidate reconstruction, không ingest thành asset đã xác thực.

### Ashanti — ASH

Không xác minh được file Commons có niên đại 1836. `Asante (Ashanti) flag.jpg` được chụp ngày **04/01/2025**, giấy phép **CC0 1.0**. Quyền sử dụng ảnh rõ, nhưng ngày chụp hiện đại không chứng minh mẫu cờ đó tồn tại năm 1836. Chỉ dùng như tư liệu hiện đại, không backdate.

### Khiva — KHI

Không tìm thấy cờ 1836 có chứng cứ. `Flag of the Khanate of Khiva.svg` mô tả lá cờ trong nội chiến **1917–1922**; Khiva đã bị Nga sáp nhập năm 1873 nên mẫu đó không thể dùng cho 1836. Một file khác `Bandera de Khiva abans 1917.svg` được Commons đánh dấu fictional. Loại cả hai cho start date.

### Buganda — BUG

Không xác minh được cờ cho năm 1836. Các file Commons thường gặp chỉ ghi khoảng **1861–1876** và **1881–1890**, ví dụ `Flag of Buganda (1861-1876, 1881-1890).svg`, giấy phép **CC BY-SA 4.0**. Các mẫu này xuất hiện sau mốc bắt đầu ít nhất 25 năm; giữ trong thư mục tham khảo đúng thời kỳ tương ứng, không backdate về 1836.

## Ghi chú riêng: Liên bang Peru–Bolivia

Đây không phải một trong các mã cờ gốc owner liệt kê nhưng có liên quan trực tiếp vì thực thể `PBC` đã tồn tại từ **28/10/1836** trong registry. Nguồn chính thức là Hiệp ước nền tảng Liên bang Peru–Bolivia năm 1837, Điều 36–37. Gói CSV tách mục PBC rõ ràng để tránh nhập nhầm vào BOL.

## Quy tắc ingest đề xuất

1. Không ingest các mục `no_verified_*`, `rejected_*`, `wrong_period`, `fictional`, `speculative` vào lựa chọn cờ khởi đầu.
2. Chỉ dùng `usable_candidate` sau khi importer mở đúng trang Commons của file, xác minh license, author, attribution, history, và có bản tải xuống hợp lệ.
3. Với CC BY/CC BY-SA, thêm attribution vào credits; với BY-SA, tuân thủ điều khoản chia sẻ tương tự đối với tác phẩm phái sinh.
4. Với PD-Iran, PD-self, PD-ineligible hoặc official insignia, không tự gộp thành một trạng thái “được phân phối ở mọi quốc gia”; ghi nhận giới hạn pháp lý riêng.
5. Không chuyển hiệu kỳ quân đội, tiêu chuẩn của nhà vua, cờ của một chiến dịch hay cờ của một chính thể kế tục thành “quốc kỳ” nếu nguồn không nói vậy.

## Nguồn đã kiểm tra

- Commons — Prussia GIF: https://commons.wikimedia.org/wiki/File:Flag_of_Prussia_(1803).gif
- Commons — Sardinia state/war ensign: https://commons.wikimedia.org/wiki/File:State_Flag_and_War_Ensign_of_the_Kingdom_of_Sardinia_(1816-1848).svg
- Commons — Sardinia civil flag: https://commons.wikimedia.org/wiki/File:Civil_Flag_and_Civil_Ensign_of_the_Kingdom_of_Sardinia_(1816-1848).svg
- Commons — Hawaii: https://commons.wikimedia.org/wiki/File:Flag_of_Hawaii_(1816).svg
- Commons — Afghanistan: https://commons.wikimedia.org/wiki/File:Flag_of_Afghanistan_(1826%E2%80%931880).svg
- Commons — Persia banners: https://commons.wikimedia.org/wiki/File:Drapeau_et_etendard_persans_1797-1848.jpg
- Encyclopaedia Iranica — Persian flags: https://www.iranicaonline.org/articles/flags-i/
- Commons — fictional Nguyễn standard: https://commons.wikimedia.org/wiki/File:Royal_Flag_of_Vietnam_(1802%E2%80%931885).svg
- Commons — Nguyễn army flag captured 1885: https://commons.wikimedia.org/wiki/File:Flag_of_the_Nguyễn_Dynasty_Army_(Musée_de_l'Armée,_Paris;_simplified_version).svg
- Commons — Zulu disputed file: https://commons.wikimedia.org/wiki/File:Flag_of_Zulu.png
- Commons — Sokoto disputed file: https://commons.wikimedia.org/wiki/File:Flag_of_the_Sokoto_Caliphate.svg
- Murray Last / International African Institute — The Early Caliphate: https://www.internationalafricaninstitute.org/downloads/sokoko_calip.pdf
- Commons — Ethiopia alleged flag: https://commons.wikimedia.org/wiki/File:Flag_of_Ethiopia_(1875%E2%80%931881).svg
- Commons — Bolivia Bandera Mayor: https://commons.wikimedia.org/wiki/File:Bandera_Mayor_de_Bolivia_(1831).png
- Commons — Bolivia vector reconstruction: https://commons.wikimedia.org/wiki/File:Greater_Flag_of_Bolivia_(1831-1851).svg
- Peruvian Congress — 1837 Fundamental Law, Arts. 36–37: https://www3.congreso.gob.pe/Docs/sites/webs/quipu/constitu/1837co.htm
- Commons — Peru-Bolivian Confederation reconstruction: https://commons.wikimedia.org/wiki/File:Flag_of_the_Peru-Bolivian_Confederation.svg
- Commons — Ashanti modern photo: https://commons.wikimedia.org/wiki/File:Asante_(Ashanti)_flag.jpg
- Commons — Khiva 1917–1922 flag: https://commons.wikimedia.org/wiki/File:Flag_of_the_Khanate_of_Khiva.svg
- Commons — Buganda later flag: https://commons.wikimedia.org/wiki/File:Flag_of_Buganda_(1861-1876,_1881-1890).svg
- Flags of the World — Buganda: https://www.crwflags.com/fotw/flags/ug-bugan.html
- Record Atlas — Yemen: https://recordatlas.org/flags/yemen-flags/
