# Lệnh mở đầu cho phiên mới (sau phiên 2026-11-29)

Dán nguyên văn khối dưới vào phiên Claude Code mới (nên dùng Opus):

```
Đọc CLAUDE.md, docs/coordination/AI_HANDOFF.md (các mục 2026-11-29),
docs/design/V3_GAP_AUDIT_2026-11-29_VI.md và docs/design/V3_UI_SCOPE_CHECKLIST_VI.md (mục "Cập nhật 2026-11-29"),
cùng tin MSG-146 đến MSG-151 trên docs/coordination/AI_MESSAGE_BOARD.md.
Branch làm việc: claude/cg72-phase-2-continue-9pzx7p. Kiểm tra HEAD khớp origin trước khi làm.
Owner giao toàn quyền kỹ thuật, hướng tới Victoria 3. Làm tiếp theo thứ tự ưu tiên dưới đây,
mỗi phần có test, chạy bộ test đầy đủ trước khi commit phần đổi engine, rồi ghi báo cáo vào AI_HANDOFF.md.
```

## Trạng thái khi kết thúc phiên 2026-11-29

- **Commit cuối:** `5b5d723` trên `claude/cg72-phase-2-continue-9pzx7p`, đã đẩy lên GitHub.
- **Test:** bộ đầy đủ 83 file, 553 test, qua hết.
- **Chạy thử chiến dịch 1836→2026** (Sandbox và Lịch sử): không crash, không NaN, lưu và nạp lại đều được.
- **Dòng lịch sử năm 1914:** chỉ lệch 1 trên 662 vùng so với mốc trước các tính năng mới.
- **Chưa gộp vào branch chính** `ccr-b27f3fb8-epfpd6`. Đẩy lên branch chính cần owner cho phép.

## Việc tiếp theo, theo thứ tự ưu tiên

1. **Số tàu thật (P1, cần cân chỉnh).** `navy.strength` hiện là vốn đầu tư chia cho `SHIP_COST`; năm 1914 Anh có khoảng 108.000 "đơn vị".
   - Cách làm: đổi sang số tàu theo lớp tàu (`SHIP_CLASSES` trong `armyComposition.ts`), giá theo thời kỳ.
   - Phải chỉnh theo: nhu cầu thép (`economy.ts`, `m.dm.steel += navy.strength*1500`), `powerScore`, ngưỡng sự kiện (`events.ts`, `navy.strength > 20`), AI (`ai.ts`, `navy.target`), đô đốc (`ADMIRALS.perShips`), hải chiến (`NAVAL_BATTLE`), xưởng tàu.
   - Có lớp lưu game cũ: đổi giá trị cũ sang số tàu khi nạp.
   - Kiểm tra: so sánh mô phỏng Lịch sử 1914 trước và sau (`tools/soak-campaign.ts` và cách so trong handoff).
2. **Hạm đội riêng và đoàn hộ tống** (checklist 175, 178): sau khi xong số tàu thật.
3. **Ảnh mặt hàng còn thiếu:** lương thực, than, vũ khí.
   - Chạy lại `python3 -I tools/media/commons_illustration_ingest.py historical_data/assets/cg72_illustration_ingest_2026-11-29.json`.
   - Công cụ dừng hẳn nếu Wikimedia trả lỗi 429; khi đó thử lại sau vài giờ.
   - Quy tắc owner: ưu tiên ảnh thật; chỉ dùng AI (Canva, dùng ít) khi không có ảnh thật; không bao giờ dùng AI vẽ cờ.
4. **Gắn mở khóa vào sự kiện lịch sử** (UNLOCK-01, MSG-151): chờ ChatGPT gửi gói sự kiện có `set_flag unlock:<NƯỚC>:<công cụ>`.
5. **Đo tốc độ trên điện thoại thật:** cần owner cài APK. Owner chấp nhận cuối chiến dịch chậm hơn nếu AI tính kỹ.
6. **Gộp vào branch chính** khi owner đồng ý.

## Lưu ý kỹ thuật

- **Không giữ tham chiếu tới đối tượng nước qua các tháng.** Sự kiện có thể thay đối tượng nước giữa chừng, nên không giữ `const c = st.countries.X` qua `stepMonth` trong test hoặc công cụ; mỗi lần cần thì đọc lại.
- **Tính năng chỉ dành cho người chơi** (sắc lệnh, thuế, quân đoàn, thuộc địa, mời người cổ động...): AI ở chế độ Lịch sử không dùng, để giữ cân chỉnh lịch sử. AI ở Sandbox dùng một phần (`ai/aiMechanics.ts`).
- **Dữ liệu nội dung:** khi đổi cờ, ảnh hoặc công nghệ, chạy thêm `tests/content.test.ts` và `tests/tech-catalogue.test.ts`.
- **Phông tiêu đề:** Cinzel không có dấu tiếng Việt; dùng EB Garamond.
