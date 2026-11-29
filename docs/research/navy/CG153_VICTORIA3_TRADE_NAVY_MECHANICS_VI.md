# CG153 — Cơ chế thương mại và hải quân trong Victoria 3

**Bản nghiên cứu:** 1.0  
**Ngày:** 29-11-2026  
**Yêu cầu:** MSG-153 trên `AI_MESSAGE_BOARD.md`, commit `a0c1c03`  
**Phạm vi tham chiếu:** cơ chế thương mại cũ trước 1.9; World Market từ 1.9; thay đổi logistics/hải quân từ 1.13; trạng thái game 1.15 được phát hành 05-11-2026.  
**Quy ước:** mọi đề xuất ghi là *đề xuất cho Victori3*, không phải khẳng định về V3.

---

## 0. Tóm tắt điều hành

Có ba thế hệ cơ chế cần tách rời:

1. **Trade Routes đời đầu (1.0–trước các Trade Revisions):** quốc gia chủ động mở tuyến giữa hai national markets; Trade Centers tự phát triển quanh market capital/ports; đường biển cần Convoys. Số lượng hàng do cấp tuyến và điều kiện thị trường/logistics chi phối.
2. **Trade Revisions (được mô tả trong Dev Diary #54, 2022):** tuyến mới bắt đầu cấp 1 và tự tăng/giảm theo tuần, đặc biệt theo profitability; mỗi tuyến chịu một khoản bureaucracy cố định; thiếu convoy hoặc shipping lane bị tấn công làm tuyến co lại; tariffs đánh trên base price ở cả đầu nhập và xuất.
3. **World Market (1.9, 17-06-2025):** bỏ hệ tuyến cũ. World Market là lớp giao dịch nằm trên National Markets; Trade Centers giao dịch tự động dựa vào chênh lệch giá và Trade Advantage. Trade Centers trở thành công trình được xây bằng Construction Sectors và có thể thuộc sở hữu của Ownership Buildings/Investment Pool. Treaty articles điều khiển trade privileges, tariffs, subventions và cấm giao dịch một mặt hàng.

Từ **1.13 (28-04-2026)**, Convoys bị loại khỏi game: Merchant Marine đảm nhiệm vận tải dân sự/port connections; Supply Ships là tài sản hậu cần quân sự. Raid Supply Lines nhắm vào Supply Ships thay cho convoy raiding cũ. Vì vậy, nếu Victori3 muốn tái hiện nhiều giai đoạn của thế kỷ XIX–XX, nên dùng versioned ruleset hoặc chuyển đổi hệ logistics theo thời đại, không trộn Convoys và Supply Ships như cùng một hệ thống hiện đại.

Về hải quân, trước 1.13, tàu phần lớn được biểu diễn qua flotilla/ship-type abstraction; từ 1.13 tàu trở thành entity riêng: được đóng tại Shipyards, có hull/crew, có thể hư hại, sửa chữa hoặc bị đánh chìm. Fleet sử dụng mission ở các sea nodes; Admiral ra lệnh; tác chiến có initiative, attack/retreat, hull/crew damage, detection/visibility. Game hiện được ghi nhận 20 loại tàu trong patch 1.13; danh mục chi tiết ở nhánh data 1.15.x có nhiều biến thể lịch sử, không nên ép toàn bộ thành 10 lớp gộp của Victori3.

---

# A. THƯƠNG MẠI

## A1. Trade Routes trước 1.9

### A1.1. Đối tượng giao dịch và luồng hàng

Trade không phải một hợp đồng trực tiếp giữa hai nhà máy. Người chơi/AI thiết lập tuyến giữa **hai national markets**; tuyến nhập tạo buy orders tại thị trường nước ngoài và sell orders ở thị trường của người nhập; tuyến xuất làm ngược lại. Hàng hóa và doanh thu được xử lý qua Trade Centers ở hai đầu thị trường. [S01][S03]

Trong thiết kế đời đầu, Trade Centers không phải công trình người chơi đặt trực tiếp. Trung tâm phát triển tại market capital và các cảng khi thị trường tham gia nhiều tuyến. Cảng, hạ tầng, dân cư và lao động sẵn có tác động đến nơi trung tâm hình thành và có thể được vận hành. [S01]

### A1.2. Hàng hóa mỗi tuyến vận chuyển bao nhiêu?

Có hai lớp điều khiển phải phân biệt:

- Ở thiết kế ban đầu, tuyến có **level/scale**; lượng hàng tăng theo quy mô tuyến và bị giới hạn bởi điều kiện thị trường, năng lực vận tải, hiệu quả tuyến.
- Trong Trade Revisions được mô tả ở Dev Diary #54, người chơi không còn tự nhập level mục tiêu. Tuyến mới bắt đầu level 1, sau đó tự tăng hoặc co lại theo tuần. Profitability là yếu tố quan trọng nhất. [S03]

**Giới hạn nguồn:** Dev Diary #39 nói chi phí Convoys phụ thuộc số sea nodes, lượng hàng và goods-specific modifier; hiệu quả lane tác động tính cạnh tranh và lượng hàng có thể vận chuyển. Tuy nhiên, các Dev Diary công khai được kiểm tra không cung cấp một công thức phổ quát dạng “mỗi level = N units” cho mọi mặt hàng/tuyến. Ghi `chưa xác minh` đối với hệ số throughput chính xác; không suy ra từ con số minh họa. [S02][S03]

### A1.3. Convoys, khoảng cách và shipping lanes

Theo Dev Diary #39 (23-03-2022):

- Convoys được **Ports** sản xuất; Ports là công trình chính phủ, cần Clippers hoặc sản phẩm tương đương theo thời đại và có thể cần thêm đầu vào khác.
- Quốc gia có một lượng Convoys cần thiết; thiếu Convoys gây penalty lên các shipping lanes.
- Shipping lane là kết nối từ cảng nguồn đến cảng đích, đi qua một hay nhiều sea nodes. Các lane hình thành cho ba lý do: Trade Routes đi tới thị trường nước ngoài; Supply Routes cấp hàng cho General ở mặt trận hải ngoại; Port Connections nối các bang hải ngoại với national market.
- Chi phí Convoys cho trade lane phụ thuộc số sea nodes, lượng hàng và modifier riêng của hàng hóa. Vì vậy đường xa thường tốn convoy hơn, nhưng không thể đơn giản dùng “km” làm biến duy nhất.
- Trade giữa hai thị trường không có biên giới đất chung cần shipping lane. Nếu một bên không có cảng thì không thể mở tuyến đường biển.
- Port connections phải nối bang hải ngoại về market capital; nếu bị cắt hoặc hiệu quả lane quá thấp, bang có thể mất khả năng tiếp cận hàng hóa từ thị trường.
- Overlord chịu phí kết nối cho các bang hải ngoại của market; subjects chia sẻ một phần Convoys cho overlord nhưng vẫn chịu phí cho trade/supply routes riêng. [S02]

**Ai tiêu thụ?** Trade Routes đường biển, Supply Routes cho quân đội hải ngoại, và Port Connections dùng Convoys trong phiên bản cũ. Các lane cộng lại tạo Supply Network. Không phải chỉ có tuyến thương mại mới tiêu thụ Convoys. [S02]

### A1.4. Trade Center thu lợi nhuận và ai nhận tiền?

Trade Centers cần bureaucrats, laborers, clerks và các POP vận hành bốc dỡ, ghi sổ, thuế và luân chuyển hàng. Paradox mô tả chúng phần lớn là hoạt động tư nhân, thường có capitalists làm chủ. Trung tâm thu revenue ở **cả hai đầu** tuyến theo lượng hàng vận chuyển và mức tuyến làm thay đổi giá tại mỗi thị trường. Doanh thu trả cho employees và được đánh thuế theo logic công trình thông thường. Vì thế, ownership, thuế và các chính sách trong nước quyết định ai hưởng lợi. [S01]

Không nên diễn giải toàn bộ gross sales của hàng thành lợi nhuận quốc gia. Cần phân biệt purchase cost, sale revenue, phí vận tải, thuế quan, chi phí vận hành và phần thu nhập của các POP sở hữu/làm việc.

### A1.5. Trade Revisions: route profitability, bureaucracy và tariffs

Dev Diary #54 (10-08-2022) mô tả các thay đổi:

- Route mới bắt đầu tại level 1, sau đó grow/shrink theo tuần dựa trên market conditions.
- Bỏ giới hạn quốc gia về số tuyến, thay bằng bureaucracy cost cố định mỗi route (không tăng theo level), nhằm khuyến khích số tuyến ít hơn nhưng có quy mô lớn.
- Profitability là biến quan trọng nhất quyết định route grow/shrink.
- Purchase price ở thị trường xuất được tính từ midpoint của giá trước khi có trade và sau khi trade tác động; sale price ở thị trường nhập tính tương tự. Trade Center kiếm phần chênh lệch giữa sale và purchase price.
- Thiếu Convoys hoặc shipping lane bị tấn công khiến tuyến co lại theo thời gian. [S03]

**Thuế quan:** cả thị trường xuất lẫn nhập đều có thể thu export/import tariff. Theo Dev Diary #54, tariff được tính trên **base price của hàng hóa**, không phải market price. Điều này khiến tariff trở thành rào cản đáng kể đối với những tuyến có biên lợi nhuận nhỏ so với lượng hàng giao dịch. [S03]

**Khi nào route tự hủy?** Nguồn Dev Diary #54 xác nhận route co lại khi lợi nhuận/logistics xấu đi, nhưng phần tài liệu được kiểm tra không chốt một ngưỡng chung cho thời điểm xóa tuyến hoàn toàn. Do vậy:

- Kết luận có nguồn: route grow/shrink theo tuần; thiếu Convoys hoặc lane bị tấn công làm route shrink; profitability là trọng số chính.
- `chưa xác minh`: ngưỡng lợi nhuận cụ thể, số tuần không hoạt động để route bị xóa, và toàn bộ điều kiện hard-close theo từng phiên bản.

Không được gán cho V3 một điều kiện tự hủy cụ thể nếu chưa đọc đúng patch/script version. [S03]

### A1.6. Customs unions, trade policy và embargoes ở hệ cũ

Trade policy được tách riêng khỏi economic system. Trade policy quản lý cách quốc gia tương tác với customs union, tariff và embargo. Embargo chịu ảnh hưởng của trade policy; Paradox mô tả protectionism có khả năng duy trì embargo hiệu quả hơn. Chi phí áp embargo được diễn giải ở mức influence/diplomacy, không chỉ authority nội địa. [S01]

Trong giai đoạn cũ, customs union là cách các nước chia sẻ một market; đừng nhầm nó với một bilateral route hay một hiệp định miễn thuế cho riêng một mặt hàng. Chi tiết phân bổ tariff trong mọi biến thể customs union không được xác minh trong nguồn chính thức được dùng ở đây, vì vậy không ghi một công thức chia doanh thu cụ thể.

---

## A2. World Market từ 1.9 “Charters of Commerce”

### A2.1. Cấu trúc mới

Bản 1.9 (17-06-2025) bỏ các Trade Routes cũ. World Market trở thành lớp phía trên National Markets. Trade Centers tự động giao dịch với World Market, tận dụng chênh lệch giá và Trade Advantage để tìm lợi nhuận. Các Trade Centers không còn tự mọc đơn thuần từ route activity; chúng là công trình xây bằng Construction Sectors và có thể được sở hữu bởi Ownership Buildings qua Investment Pool. [S04]

Điểm khác biệt về game design: người chơi không còn điều khiển từng route import/export cụ thể. Thay vào đó, người chơi định hình năng lực, ownership, trade policy, treaties và động cơ đầu tư; Trade Center trở thành tác nhân thương mại tự động.

### A2.2. Giá địa phương, giá World Market và Trade Advantage

Không nên coi World Market là “một giá thế giới duy nhất mà mọi POP luôn mua bán trực tiếp”. National Markets vẫn tồn tại. World Market là tầng trao đổi bên ngoài; Trade Centers kết nối giao dịch giữa cung/cầu trong thị trường nội địa và cơ hội giao dịch bên ngoài. Giá ở thị trường nội địa tiếp tục phản ánh điều kiện riêng của market; chênh lệch so với giá World Market tạo động cơ nhập/xuất.

**Trade Advantage** là lợi thế tương đối khi Trade Centers cạnh tranh giao dịch một loại hàng; patch 1.9 xác nhận Trade Centers dùng price differences và Trade Advantage để tạo lợi nhuận. Prestige Goods có thể làm tăng Trade Advantage. [S04]

**Giới hạn nguồn chính thức:** bản patch notes xác nhận nguyên lý, nhưng không công bố đầy đủ một công thức tổng quát được kiểm chứng ở mọi bản hotfix cho local/world price, trade advantage, throughput và cách phân bổ năng lực giữa tất cả quốc gia. Không đưa các công thức tìm thấy trong fan guide/tutorial transcript vào như quy tắc chính thức. Có thể dùng fan tutorial để tìm đường kiểm tra trong game, nhưng cần tự đối chiếu tooltips/version trước khi biến thành acceptance test.

### A2.3. Trade Centers được tạo ở đâu, cần gì, tạo ra gì?

Từ 1.9, Trade Center là công trình có thể xây qua Construction Sector; doanh nghiệp/công ty được phép xây, mua và vận hành Trade Centers thông qua Trade Charter. Hệ thống Ownership Buildings và Investment Pool có thể nắm quyền sở hữu. [S04]

Từ quan điểm mô hình dữ liệu, điều này gợi ra các biến độc lập:

- `construction_cost` và tiến độ xây công trình;
- `ownership_share` / chủ sở hữu (state, private company, POP group);
- `trade_capacity` / throughput;
- `trade_advantage` theo mặt hàng/market;
- `local_market_price`, `world_market_price`;
- tariffs, subventions, treaty privileges;
- labor/employee costs và distributions.

Không có cơ sở để khẳng định chỉ riêng một cảng cụ thể luôn tạo ra Trade Center tại một bang cố định trong phiên bản mới. Điều này phải được kiểm tra từ quy tắc đặt building và in-game tooltip theo version.

### A2.4. Treaties, Trade Privileges, tariffs, subventions và embargo theo hàng

1.9 bổ sung hệ Diplomatic Treaties có thể kết hợp nhiều articles như Alliance, Trade Privileges và Transfer Money; hai bên có thể đề xuất sửa điều khoản/đàm phán lại hoặc ép treaty qua war goal. [S04]

Các treaty articles liên quan trực tiếp đến World Market bao gồm:

- **No Tariffs on Goods:** bên ký không được áp tariff với mặt hàng chỉ định khi giao dịch với World Market.
- **No Subventions on Goods:** cấm dùng trợ cấp cho mặt hàng được chỉ định.
- **Prohibit trade of good with World Market:** cấm giao dịch mặt hàng đó với World Market.

[S05]

Do đó phải tách biệt `tariff`, `subvention`, `trade privilege`, `ban/prohibit trade` và `embargo` thành các điều khoản/chính sách riêng; đừng gộp hết vào một boolean `tradeAllowed`.

### A2.5. Blockade và Market Access

Trong 1.9, Admiral có thể ra lệnh Blockade nhắm các cảng thù địch kết nối với Sea Node mà hạm đội đang hiện diện. Cường độ phong tỏa làm giảm World Market Access, Shipping Lane Efficiency và throughput của các công trình trong Port Hub. [S06]

Đây không đơn thuần là một penalty giá: blockades là một hành động hải quân tạo ra tác động kinh tế và logistics qua mạng biển. Cần lưu riêng:

- blockade strength/efficiency;
- các ports/states bị áp chế;
- sea node và tuyến logistics liên quan;
- tỷ lệ giảm market/world access;
- tỷ lệ giảm throughput Port Hub;
- thời gian duy trì và khả năng chống phá phong tỏa.

Nguồn patch note nói mức giảm phụ thuộc Blockade Strength; không đưa một hệ số chung phù hợp cho mọi node.

---

## A3. Convoys cũ, Merchant Marine và Supply Ships hiện đại

### A3.1. Mô hình Convoys trước 1.13

Convoys là đơn vị năng lực vận tải quốc gia, được Ports sản xuất bằng Clippers hoặc hàng hóa tương đương theo thời đại. Convoys được tiêu thụ/đòi hỏi bởi Trade Routes đường biển, Supply Routes quân đội hải ngoại và Port Connections của các bang hải ngoại. Chi phí thay đổi theo số sea nodes, lượng hàng, goods modifiers, số battalions và infrastructure usage tùy loại lane. [S02]

Trong Trade Revisions, thiếu convoy hay bị convoy raiders tấn công làm Shipping Lane hiệu quả thấp hơn; route trade shrink theo thời gian. [S03]

### A3.2. Từ 1.13: Convoys bị loại

Patch 1.13 (28-04-2026) loại bỏ Convoys:

- **Merchant Marine** thay thế vận tải dân sự, bao gồm cả kết nối cảng.
- **Supply Ships** thay thế logistics quân sự.
- Supply Ships được đóng như tàu quân sự qua Shipyards; lượng cần thiết phụ thuộc supply consumption và khoảng cách tới HQ/Logistics Center.
- Đoàn quân hải ngoại được tổ chức theo Supply Route từ Logistics Center tại HQ.

[S07][S08]

Đây là thay đổi mang tính kiến trúc. Không nên mô hình hóa Convoys như một good stock chung trong hải quân hiện đại nếu muốn đồng bộ theo V3 1.13+.

### A3.3. Convoy raiding cũ và Raid Supply Lines mới

Sau 1.13, nhiệm vụ **Raid Supply Lines** thay thế Convoy Raiding cũ: hạm đội tìm và giao chiến với Supply Ships ở sea nodes mục tiêu; muốn gây tổn thất logistics thực tế phải đánh chìm Supply Ships. Nhiệm vụ **Protect Supply Lines** bảo vệ các tàu tiếp tế. 1.15 tiếp tục mở rộng tooltip/hiển thị kết quả các mission raid/protect theo từng sea region. [S08][S09]

Tách biệt hai hoạt động:

- **Piracy/Privateering:** các quốc gia chưa được công nhận có thể chiếm hàng giao thương đi qua sea nodes rồi bán hàng cướp được vào thị trường của mình; quốc gia được công nhận có phiên bản privateering chỉ khi đang chiến tranh hoặc Naval Hostilities. Có mission Hunt Pirates để tiêu diệt hạm đội cướp biển. [S10]
- **Raid Supply Lines:** đánh vào tàu hậu cần quân sự, giảm supply đến formation; không còn đánh vào số Convoys dân sự như hệ thống cũ. [S08][S09]

### A3.4. Kết luận logistics theo version

| Giai đoạn | Vận tải dân sự | Hậu cần quân sự | Tấn công hậu cần |
|---|---|---|---|
| Trước 1.13 | Convoys qua Ports/Shipping Lanes | Convoys qua Supply Routes | Convoy Raiding làm giảm lane effectiveness |
| 1.13+ | Merchant Marine | Supply Ships + Logistics Centers | Raid Supply Lines đánh chìm Supply Ships |

---

# B. CÁC LOẠI TÀU VÀ HẠM ĐỘI

## B1. Lớp tàu theo vai trò và thời đại

Bản 1.13 nói có 20 ship types và công nghệ mở khóa được điều chỉnh. Danh mục 1.15.x trên Vic3 Tabula phân loại nhiều biến thể hơn theo nhóm Capital, Cruisers, Torpedo Craft và Supply; đây là nguồn thứ ba trích xuất data của game, không phải công bố chính thức của Paradox, nên dùng như bảng tra cứu sơ bộ và kiểm chứng lại trong bản game/script cụ thể. [S11][S12]

| Nhóm vai trò | Ví dụ loại tàu theo V3 | Tiến trình công nghệ (khái quát) | Vai trò chính |
|---|---|---|---|
| Tàu chủ lực / capital | Ship of the Line, Monitor, Early Ironclad, Coastal Defense Ship, Modern Ironclad, Pre-Dreadnought, Dreadnought, Super Dreadnought | Từ hạm đội buồm → tàu hơi nước/bọc sắt → thép → tiền-dreadnought → dreadnought/super-dreadnought | Hỏa lực tuyến đầu, chịu đòn, quyết định sức mạnh hải chiến mặt nước và sức ép phong tỏa |
| Tàu tuần dương / cruiser | Frigate, Iron Frigate, Protected Cruiser, Armored Cruiser, Light Cruiser, Seaplane Tender | Frigate thời buồm/hơi nước → bọc sắt → cruiser thép bảo vệ/giáp → light cruiser → tàu mang thủy phi cơ | Trinh sát, tuần tra, hộ tống, kiểm soát node và đánh mục tiêu nhẹ; armored cruiser tăng khả năng giao chiến mặt nước |
| Vận tải quân / troopship | Early Troopship, Troopship | Tăng theo công nghệ vận tải/đóng tàu, chi tiết unlock phụ thuộc version | Tăng năng lực chở quân/đổ bộ, không đồng nghĩa với tàu chủ lực |
| Ngư lôi / torpedo craft | Torpedo Boat, Torpedo Boat Destroyer | Self-Propelled Torpedoes → Sea Lane Strategies (theo data extractor 1.15.x) | Đòn tấn công nhanh, gây nguy cơ cho tàu lớn; cần được tàu hộ tống/chống ngầm bảo vệ |
| Khu trục hạm / destroyer | Destroyer | Sea Lane Strategies/Destroyer technology (theo data extractor 1.15.x) | Hộ tống, screening, chống tàu ngư lôi và chống ngầm; không nên gộp với cruiser về chiến thuật |
| Tàu ngầm | Submarine | Submarine technology; về sau có động cơ diesel-điện/tiến bộ propulsion theo thời đại | Tấn công lén, sea denial, phá tuyến tiếp tế và buộc đối phương phân bổ lực lượng hộ tống |
| Tàu sân bay | Aircraft Carrier | Aircraft Carrier technology | Chiếu sức mạnh không quân ra biển, trinh sát và tấn công tầm xa; không phải battleship có súng lớn |
| Tàu tiếp tế | Supply Ship | Đóng tại Shipyard, sử dụng Ship Construction | Duy trì supply cho formation ở xa; không tính như tàu chiến tuyến |

**Không có một thứ tự tech tuyến tính duy nhất áp dụng cho mọi quốc gia:** technology, law, country-specific content, DLC và game rules có thể làm khác thời điểm unlock. Bảng trên là nhóm/tiến trình vai trò, không phải cam kết ngày unlock cho mọi nước.

## B2. Vai trò trong hải chiến và chiến dịch

### B2.1. Hải chiến mặt nước

Từ 1.13, ship trở thành object riêng và naval combat xét Initiative; tàu chọn đánh hoặc rút lui; đòn đánh gây hull damage hoặc crew damage, chịu ảnh hưởng attack và armor. Chuyển từ gỗ sang thép có tác động đáng kể. [S07]

Từ góc độ mô hình vai trò:

- Capital ships cung cấp vỏ giáp/hỏa lực và là nền tảng đánh chiếm ưu thế mặt nước.
- Cruisers/torpedo destroyers/destroyers làm screen, trinh sát và bổ trợ nhiệm vụ; không nên mặc định cruiser có cùng profile với destroyer.
- Submarines gây áp lực bất đối xứng lên tàu lớn và supply lanes.
- Carriers tạo năng lực không kích/chiếu sức mạnh, khiến combat fleet có thêm một trục không phải pháo hạm.

Đây là phân loại vai trò để chuyển thành game system; chỉ các thuộc tính initiative/attack/armor/hull/crew damage là chi tiết được xác nhận trong patch notes.

### B2.2. Hộ tống

- Trước 1.13, convoy protection/raiding hoạt động quanh Shipping Lanes và Convoy pool; thiếu convoy làm giảm hiệu quả mạng biển. [S02][S03]
- Từ 1.13+, Protect Supply Lines bảo vệ Supply Ships ở các sea nodes; Raid Supply Lines là nhiệm vụ đối kháng tương ứng. [S08][S09]

**Đề xuất cho Victori3:** tách `escort` khỏi `combat power`. Destroyer/frigate có `screening`/`anti_submarine` cao; cruiser có `patrol/recon`; capital ship có `surface_power`; carrier có `air_projection`; submarine có `raiding/stealth`. Chỉ dùng tổng số tàu làm strength khiến hai hạm đội gồm 20 tàu sân bay và 20 tàu phóng lôi bị coi ngang nhau.

### B2.3. Cướp tuyến hàng và phong tỏa

- V3 1.13+: Piracy/privateering cướp hàng thương mại đi qua sea nodes; Raid Supply Lines đánh supply ships; Blockade cắt World Market Access/Shipping Lane Efficiency/port throughput. [S06][S10]
- Fleet có thể hiện diện tại nhiều sea nodes với hiệu quả mission bị giảm; các fleet phát hiện nhau theo detection/visibility và có thể bị intercept khi di chuyển qua node. [S07]

### B2.4. Đổ bộ và vận tải quân

Từ 1.13, quân đội đi qua biển cần một fleet có đủ troop transport capacity. Đơn vị phải embark vào fleet rồi mới disembark ở mục tiêu; di chuyển xa thường làm tăng Supply costs. Naval Fortifications tạo ngưỡng phòng thủ tối thiểu mà quân xâm lược phải vượt qua và tăng defense bonus theo tỷ lệ lực lượng. Marines gắn với fleet hiệu quả hơn regular troops khi naval invasion. [S07]

**Không đánh đồng troopship với supply ship:** troop transport chở lực lượng chiến đấu; supply ship duy trì đường hậu cần. Một fleet có thể có cả hai capability nhưng chúng phải là hai pool riêng.

---

## B3. Fleet, Admiral, Naval Base/Port và chi phí duy trì

### B3.1. Tổ chức fleet

Trong 1.13+, tàu là entity; các mission hoạt động theo fleet ở sea nodes. Admiral điều khiển các lệnh/mission hải quân như Blockade, Port Bombardment, Piracy/Privateering, Hunt Pirates, Raid Supply Lines và Protect Supply Lines (tùy version/content). Fleet có thể phân bổ hiện diện lên nhiều sea nodes nhưng hiệu quả nhiệm vụ giảm khi dàn mỏng. [S06][S07][S10]

Nguồn chính thức được dùng không xác nhận một định mức phổ quát kiểu “mỗi Admiral điều khiển tối đa N tàu” hay “mỗi flotilla có đúng N ship” phù hợp cho mọi phiên bản. Không tự chế số lượng.

### B3.2. Công trình và chuỗi sản xuất

Từ 1.13:

- **Shipyards:** tạo Ship Construction capacity theo tuần để đóng tàu quân sự và Supply Ships; vẫn sản xuất hàng dân sự như Clippers/Steamers. Tốc độ đóng tàu khác nhau đáng kể; dreadnought mất nhiều năm trong ví dụ của Paradox, torpedo boat đóng nhanh hơn. [S07][S08]
- **Naval Administration:** tạo pool thủy thủ/crew để manning các ship. Tàu có thể không hoạt động đầy đủ nếu thiếu crew. [S07]
- **Logistics Center:** được tạo tự động tại HQ của formation; gom nhu cầu hàng hóa phục vụ formation rồi supply route truyền tới đó. [S08]
- **Port/Port Hub:** điểm kết nối sea nodes, shipping lane và world market access; blockade làm giảm throughput và access. [S06][S07]

**Naval Base:** các nguồn công khai được kiểm tra ở đây không đủ để lập một bảng công thức cập nhật theo version về số flotilla/ship mà mỗi cấp Naval Base hỗ trợ. Nên xác minh từ game data 1.15.x trước khi chuyển mô hình Naval Base cũ sang cơ chế tàu entity mới.

### B3.3. Hàng hóa tiêu thụ và chi phí

1.13 xác nhận ship construction và repair tiêu thụ goods ở Shipyards tùy loại tàu; tàu cần một lượng Naval Construction capacity để duy trì. Thiệt hại phải đưa tàu về port để sửa. Ship Designer có các nhóm Armor, Armament, Propulsion, Supply Capacity; nâng cấp loadout làm tăng construction cost theo dạng phi tuyến. [S07]

Patch 1.13 loại bỏ hai military goods cũ `Man-o-War` và `Ironclad`. Vì vậy không nên hardcode một mặt hàng `Man-o-War` duy nhất đại diện cho mọi tàu bọc sắt/thiết giáp hiện đại. [S07]

**Chưa xác minh bằng nguồn đã tìm:** bảng chính xác từng đầu vào (gỗ/thép/than/dầu/đạn dược...) theo ship type; số Naval Construction cần trên mỗi tàu; tỷ lệ repair goods trên mỗi hull point. Không được đưa vào model như dữ liệu chính thức chỉ từ suy luận lịch sử. Claude có thể đọc game files/production methods 1.15.x để lấy đúng con số nếu cần.

---

# C. ĐỐI CHIẾU 10 LỚP TÀU CỦA VICTORI3

`src/engine/systems/armyComposition.ts` hiện định nghĩa 10 ID và công nghệ mở khóa. Đây là **technology/era selector** (hàm `shipClasses()` lọc các class quốc gia đã mở khóa), chưa phải đầy đủ danh sách lực lượng và vai trò tác chiến của một fleet. Vì vậy vấn đề chính không phải thêm thật nhiều ID; vấn đề là một ID đang kiêm nhiều ý nghĩa mà V3 tách riêng.

| ID trong Victori3 | Công nghệ hiện tại | Mapping V3 gần nhất | Nhận xét/đề xuất |
|---|---|---|---|
| `ship_of_the_line` | Có từ đầu | Ship of the Line | Đúng cho đầu thời kỳ; nhóm capital ship buồm |
| `screw_frigate` | `screw_frigates` | Frigate/Iron Frigate | Nên mang role `cruiser_escort`/`screen`; không phải battleship |
| `ironclad` | `ironclads` | Monitor/Early Ironclad/Coastal Defense Ship | Quá rộng: monitor, ironclad đại dương và coastal defense ship có profile khác nhau; giữ ID nhưng thêm subtype hoặc role config |
| `torpedo_boat` | `torpedo_boats` | Torpedo Boat | Chuẩn; role `torpedo_attack`, độ bền thấp, không tính capital strength ngang nhau |
| `steel_cruiser` | `steel_warships` | Protected/Armored/Light Cruiser | ID gộp được cho abstraction nhưng nên có `cruiser_type`/subrole để biểu diễn khác biệt scout/armored/light |
| `dreadnought` | `dreadnoughts` | Dreadnought/Pre-Dreadnought (cần phân tách) | Không nên gộp pre-dreadnought với dreadnought vì mốc công nghệ và combat impact khác nhau |
| `submarine` | `diesel_electric_submarines` | Submarine | Tốt cho nhánh tàu ngầm thông thường; công nghệ động cơ/độ ồn/tầm hoạt động có thể là module riêng |
| `aircraft_carrier` | `aircraft_carriers` | Aircraft Carrier | Đúng; cần role `carrier_strike` và máy bay embarked, không dùng attack kiểu pháo hạm |
| `nuclear_submarine` | `nuclear_submarines` | Modern SSN/SSBN | Thiếu phân biệt tàu ngầm tấn công hạt nhân (SSN) với tàu ngầm mang tên lửa đạn đạo (SSBN) |
| `missile_destroyer` | `guided_missile_ships` | Destroyer / guided-missile surface combatant | ID hiện đại hợp lý; tách destroyer hộ tống khỏi frigate/corvette và tuần dương hạm tên lửa nếu gameplay cần |

### C1. Lớp đang thiếu hoặc đang bị gộp

1. **Pre-dreadnought**: thiếu ID rõ ràng; rất quan trọng giai đoạn 1880–1905 và là khoảng chuyển tiếp trước dreadnought.
2. **Monitor/Coastal Defense Ship**: đang bị gom trong `ironclad`, dù vai trò ven bờ khác thiết giáp hạm viễn dương.
3. **Protected/Armored/Light/Scout Cruiser**: `steel_cruiser` bao trùm quá nhiều loại; nên dùng role/subtype thay vì tạo quá nhiều công nghệ mới.
4. **Frigate/corvette/escort**: hiện chỉ có `screw_frigate`, không có một hệ role hộ tống và chống ngầm xuyên thời đại.
5. **Torpedo Boat Destroyer / Destroyer**: `torpedo_boat` và `missile_destroyer` để trống khoảng phát triển destroyer thời than-thép/WWI/WWII.
6. **Troopship/landing transport/amphibious assault**: thiếu năng lực chuyên biệt chở quân. Không nên dùng carrier hoặc merchant shipping thay thế mà không có transport capacity.
7. **Supply Ship / Fleet Auxiliary**: thiếu hẳn lớp hậu cần quân sự; `navy.strength` hiện cũng không phân biệt combat ship với logistics ship.
8. **Mine warfare / minesweeper**: không có ID, có thể thêm ở lớp mission/support nếu hệ thống chiến tranh cần rà phá thủy lôi.

### C2. Hợp nhất hay tách?

Không khuyến nghị xóa/gộp ID ngay. Cấu trúc sạch hơn:

- `ship_class`: tiến trình công nghệ/đời tàu (10 IDs hiện có có thể giữ để tương thích save).
- `ship_role[]`: `capital`, `cruiser`, `screen`, `torpedo`, `submarine`, `carrier`, `amphibious_transport`, `supply`, `mine_warfare`.
- `ship_stats`: hull, armor, attack, initiative, speed, detection, stealth, transport_capacity, supply_capacity, blockade_strength, screening, raiding.
- `ship_cost_profile`: goods và Naval Construction/upkeep; không dùng một annual price scalar thay cho toàn bộ cost.
- `fleet_mission`: battle, patrol/intercept, protect_supply, raid_supply, blockade, invade/transport, bombard, piracy/privateering.

Điều này cho phép cùng một class tech có thể đảm nhiệm một số role khác nhau qua modules/doctrine, đồng thời không buộc một tàu chiến tuyến, tàu ngầm và tàu tiếp tế quy về 1 `strength` đồng nhất.

---

# D. GỢI Ý CHUYỂN HÓA CHO VICTORI3

## D1. Thương mại

`TRADE-01` trong `src/engine/systems/tradeRoutes.ts` hiện là mô hình pooled world market; route tăng `goodOpenness` hai đầu, hiệu quả bị scale bằng convoy capacity, route cost authority, war/isolationism/partner-gone có thể đóng route, AI chưa tự mở route. Đây là implementation riêng của Victori3, không phải code parity với V3 1.9.

**Khuyến nghị theo pha:**

1. Giữ model hiện tại như một abstraction nhẹ nếu mục tiêu là playable historical sandbox.
2. Bổ sung `localMarketPrice` vs `worldMarketPrice`, `tradeAdvantage`, `tradeCenterThroughput`, ownership/revenue để có cơ sở tiến gần hệ 1.9.
3. Đưa logistics dân sự/quân sự thành hai pool tách biệt; nếu chọn ruleset thế kỷ XIX dùng `convoy` legacy; nếu chọn thời kỳ 1.13+ dùng `merchantMarine` và `supplyShips`.
4. Không dùng route openness làm proxy đồng thời cho route volume, profitability và market access. Các biến có thể tương tác nhưng cần lưu tách riêng.
5. Xác định rõ policy: route đóng khi nào, bị suspended khi thiếu capacity ra sao, có grace period và hysteresis hay không; ghi đây là thiết kế Victori3 nếu không trích được V3 script/version.

## D2. Hải quân

`fleet.ts` hiện quy đổi mọi principal ship class về một đơn vị `navy.strength`. Comment trong file định nghĩa battleship, cruiser, destroyer, carrier và submarine of era đều được tính là 1 ship. `shipCost(year)` được ghi rõ là **calibration**, không có nguồn. Đừng thay bảng giá bằng một con số lấy từ một fleet total không tương thích; dữ liệu thô nằm trong `data/naval_counts_by_class.csv` kèm ngày, phạm vi và uncertainties.

Khuyến nghị:

- `navy.strength` nếu giữ thì định nghĩa là **combat-ship count** có một danh sách loại tàu được bao gồm; không tính Supply Ship, troop transport, coast guard, patrol/minesweeper nếu không có hệ số phù hợp.
- Tính `fleetPower` theo vai trò/tech/stat sum thay vì tổng số tàu.
- Tách `fleetCombatPower`, `screening`, `seaControl`, `blockadeStrength`, `raidingPower`, `transportCapacity`, `logisticsCapacity`.
- Tách tiền đóng tàu (capital expenditure), upkeep hàng hóa và sửa chữa; không dùng một `shipCost(year)` scalar vừa làm giá đóng vừa làm chi phí duy trì cho tất cả loại tàu.
- Gắn từng benchmark quốc gia/năm với `source_id` và `measurement_scope`; nếu benchmark không có cùng phạm vi đếm thì không fit curve trực tiếp.

---

# E. SỔ NGUỒN CHÍNH CHO CG153

Các ID đầy đủ, URL, ngày và phạm vi được liệt kê trong `SOURCES.md`.

- [S01] Paradox Dev Diary #38 — Trade Routes & Tariffs, 16-03-2022.
- [S02] Paradox Dev Diary #39 — Shipping Lanes, 23-03-2022.
- [S03] Paradox Dev Diary #54 — Trade Revisions, 10-08-2022.
- [S04] Victoria 3 1.9 release notes / Dev Diary #151, 17-06-2025.
- [S05] 1.9 treaty articles: No Tariffs, No Subventions, Prohibit Trade of Good with World Market.
- [S06] 1.9 Blockade order and effects on World Market Access/Shipping Lane Efficiency/Port throughput.
- [S07] Victoria 3 1.13 / Dev Diary #182, released 28-04-2026.
- [S08] Dev Diary #175 — Free Update 1.13 Overview, 19-03-2026.
- [S09] Victoria 3 1.15 patch notes, released 05-11-2026.
- [S10] 1.13 piracy/privateering/Hunt Pirates mission.
- [S11] Vic3 Tabula, 1.15.x ship-type/technology extraction (third party; verify against local game files).
- [S12] Victori3 Mobile source: `tradeRoutes.ts`, `fleet.ts`, `armyComposition.ts` at branch `claude/cg72-phase-2-continue-9pzx7p`, fetched 29-11-2026.
