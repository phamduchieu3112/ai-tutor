# Nhật ký nâng cấp AI Tutor

Các mốc bên dưới ghi nhận từng lần kiểm thử. Tệp bằng chứng trong máy thử được giữ riêng. Xem [quy tắc chấm](GRADING_RULES.md) và chạy `npm run verify:release` với Node 24, npm 11, Chrome và cache npm đã cài đủ theo lockfile để kiểm tra bản hiện tại.
HEAD 3ecf9c3f955e0a2f8a98bc874aad95ff15a9a75a. Git sạch phần tracked. Có sẵn 3 Markdown ở gốc, docs/review và de-cuong-md chưa theo dõi, giữ nguyên. Không đưa tài liệu cá nhân vào bản sao.
Mốc D7 tại %LOCALAPPDATA%/AITutor-checkpoints/3ecf9c3-20261220/initial. So hashes.txt trước/sau bằng Compare-Object, chỉ phục hồi từng tệp khớp hash sau sửa, giữ riêng mọi thay đổi mới và tệp mới trước khi quay lui.
Node 24.22.0, npm 11.19.1, Playwright dev để tự động hóa Chrome, không tăng bundle. Thao tác UI 5 s, tải trang 15 s, HTTP 15 s, AI mock 52 s. Hết hạn báo lỗi, dừng thao tác, thử lại thủ công cùng dữ liệu.
Kho none/unranked 50, Bronze 200, Silver 500, Gold/Diamond vô hạn theo effectiveLimits, addOrMergeDeck. Không thấy maxQ riêng của Studio/LMS. Thi, sổ sai, xuất từ Bronze, studioAdv/shuffle/splitReview từ Silver, merge/chunk từ Gold, backupSync từ Diamond. Giữ can theo luồng.
0a đang xác lập kiểm thử. 0b lưu và phục hồi → 0c chấm và editor → 0d giao bài và Q01–12 → 1 đo → 2 URL và tách module → 3 giao diện → 4 Converter → 5 ôn → 6 kiểm chứng kép, stress và hồ sơ.
0a • build 16 asset, node --test tests/api.test.js đạt cả byte, 404 và restart. Runner âm tính exit 1. Chrome 159 JS 1570571 byte. Kho 0 và 5, quan sát sau điều hướng lần lượt 586 và 520 ms, ca 5 lỗi. Đã mở demo, Xem bản cũ ở 390 và 1366, xem 8 ảnh. Đo 50 mẫu sau 3 lần nóng tại baseline.json. Sang 0b. Mốc 0a cùng thư mục với initial.
0b • node --test --test-name-pattern="kho|pull|P01" tests/regression.test.js đạt 3/3. Chờ điều hướng khởi tạo xong để không hủy GET. Tránh PUT vô cớ từ migration quiz và Vocab rỗng. Tiếp 0c sáu dạng, 0d lưu nguyên tử, xung đột và LMS.
0c • 2 test core, 4 hồi quy và 1 hành trình kép Studio đạt. Đã đổi toast sau khi xem ảnh. Mốc 0c. Tiếp 0d giao và nộp bài qua HTTP. P04 đã tái hiện 2 bản ghi cùng lượt.
0d đang kiểm tra • lần đầu verify:release tutor-qa-dkzuHR. Hai lượt 20/20, 100 seed và 20 hành trình đạt. Benchmark lỗi do mở lại đúng phiên thay cho danh sách. Còn khoảng trống tests/coverage.json. Không qua cổng. Tiếp sửa benchmark, thử quyền gói, hiệu năng và bố cục độc lập.

## Kiểm chứng mở rộng ngày 20/12

| Mốc | Tình trạng và bằng chứng | Chưa xong |
|---|---|---|
| 0a | Có mốc, quy tắc, Chrome và HTTP tạm, runner âm tính, kiểm kê | Baseline 1.000 chưa có assert cỡ thực, chỉ dùng tham khảo |
| 0b | Kho, pull 101 lượt, phục hồi, metadata, quota, AudioContext đã có bằng chứng hồi quy | Migration và ghi đồng thời đa thiết bị |
| 0c | Dùng chung QuizCore, editor và hành trình thủ công sáu dạng | Đối soát mọi nguồn nhập |
| 0d | Có snapshot, hash, chấm tay, nháp có phiên bản, thu hồi và nộp HTTP. Hai lượt chạy đủ 12 mã nhóm | Chưa qua cổng vì còn thiếu ca con theo QUIZ_ACCEPTANCE |
| 1 | Đo render, kho, chấm, đo khung hình. Tối ưu đọc tiến độ và truy vấn câu sai | Thiếu đo bộ nhớ, bất biến nhiều kho và mọi kịch bản tải |
| 2 | Tách quiz-core, attempts, adaptive, nạp từ điển khi cần. Kiểm tra một số deep link, manifest và bản cài sạch | Chưa đạt giảm 50%, chưa đủ cache, hợp đồng API cũ và mới, định tuyến |
| 3 | Tổng quan, điều hướng học, Studio và lớp học đã xem ảnh. Kiểm tra 5 cỡ trang chủ và phiên học | Chưa thiết kế lại mọi màn và thử hết menu, focus, ngôn ngữ |
| 4 | Đoạn stream hiển thị tiến độ, ghép khi xong. Cache cục bộ, thử parser 300 câu | Còn thiếu adapter giả lập đầy đủ cho lỗi, chi phí, hủy tác vụ AI và retry |
| 5 | Cờ adaptiveReview tắt mặc định. Kiểm tra lịch và chạm 5 câu | Chưa đủ phân tích năng lực, thời gian hoạt động, sao lưu lịch riêng và nhiều máy |
| 6 | Có cổng kép, stress, báo cáo. Xem QA và BUGS | CHẶN PHÁT HÀNH. Kiểm tra còn thiếu theo tests/coverage.json và QA |

Các thay đổi sau 0d ở phạm vi độc lập, không coi như vượt điều kiện chuyển giai đoạn. Các việc phụ thuộc nghiệm thu 0d vẫn khóa. Không gọi AI, mail, thanh toán, kho thật hay triển khai.

Mốc D7 trong %LOCALAPPDATA%/AITutor-checkpoints/3ecf9c3-20261220 theo thứ tự initial → 0a → 0b → 0c → 0d-partial → 0d-independent → final. Đối chiếu hashes.txt và inventory.txt ở cặp liền kề, xem danh sách mới và đã đổi trong changes.json ở final. Chỉ quay lui khi mã hiện tại còn khớp đích. Giữ riêng mọi bản mới trước khi phục hồi tệp từ mốc trước. Xem MIGRATION_ROLLBACK. Chưa stage hoặc commit.


### Kết luận bản 9f944cbb

Hai lượt 32/32, 100 seed, 20 hành trình tạo tay, 2 nhập JSON và 2 lớp học. verify:release trả 1. Báo cáo QA (tệp cục bộ `QA.md`), chi tiết (tệp cục bộ `QUIZ_ACCEPTANCE.md`), thời gian (tệp cục bộ `BENCHMARKS.md`), cách lặp trên Firefox và WebKit (tệp cục bộ `EXTRA_CHECKS.md`). Ứng dụng cục bộ có đường /demo, chỉ dùng dữ liệu mẫu. Quyền triển khai giữ nguyên.
 
## Đợt tiếp tục sau 9f944cbb
 
Mốc continuation-1 đối chiếu bản trước, Q05 hai hồ sơ, Q10–12 mất phản hồi và QR, Q02/Q04 nhập đề. Sau đó tìm được hàm D bị mất trong Converter. Đã sửa và chạy lại đường tệp thật. Mốc continuation-2 bổ sung IME qua CDP, bfcache thật, so điểm, giao dịch và phân quyền local, hạn chung cho AI, lịch Vocab, khôi phục phiên ôn thích ứng và số đo bộ nhớ. Cổng đối chiếu tên từng ca với tests/coverage.json, thời lượng và tổng số, kiểm tra cả tệp test ngoài danh sách. Đang chạy verify:release, chưa kết luận ở mốc này. 

## Cổng 0d và mốc tải trang

Ngày 20/12/2026. Bản tại continuation-2 đạt verify:release với hai lượt sạch 53/53, stress 100 seed và 20 vòng tạo tay, hai ca nhập và ba ca giao nhận qua HTTP, trình điều khiển file một tiến trình. Xem nhật ký (tệp cục bộ `evidence/phase0d/run.json`). Sau mốc này, dùng bản sao tạm chỉ gồm mã đã băm để thử nạp theo route, kiểm tra song song và tích hợp về workspace sau khi kiểm tra lại 68 hash. Không có thay đổi người dùng trong tập tệp đó. Checkpoint continuation-3 bổ sung bốn test. Chạy lại cổng đầy đủ sau thay đổi.

## Kiểm tra continuation-4

Bản 137bbd9d thất bại ở cả hai lượt và stress do nháp có thể bị hủy khi đang nộp. Đã giữ kết quả cũ, bổ sung đối chứng, sửa luồng nộp và đưa cả ca nhanh và ca trễ vào cổng. Xem T12 trong sổ lỗi (tệp cục bộ `BUGS.md`). Chạy lại từ đầu trên d642d6c37ecb.

## Nghiệm thu v2.0.0 + Chuẩn hóa Prompt (`20/12/2026`)

- Đã sửa triệt để nguyên nhân `Q07` (`vocab.js:3982` trả promise `pullAndAutoMigrate`, `app.js:945` chờ `initAppData` hoàn tất với cờ `window.__aiTutorInitDone`, `tests/browser.js:29` đợi khởi tạo hoàn tất — giữ nguyên toàn bộ assertion nghiêm ngặt).
- Hợp nhất `CONVERTER_MASTER_PROMPT` (`AT-MASTER-01`, 9.002 ký tự, SHA-256 `19763cf50921ddd4ad841393de299507ef95f412675b96dbd2699356a0ca2c2b`) về 1 nguồn duy nhất tại `digitizer-engine.js`.
- Tách 10 prompt vận hành (`AT-PRIV-01..10`, `packSha256=3e41c1ef33a4058997bcc3ada19da00caa8da9cd6d897e2321926eff222c9900`) ra ngoài Git qua `lib/prompt-store.js` (`file` → `kv` → `supabase`, `GET /api/ai/runtime-prompts` `Cache-Control: private, no-store`), giữ migration `supabase/migrations/20261220_private_ai_prompts_rls.sql` sẵn sàng khi Supabase project `supabase-citron-zebra` được resume.
- Kết quả `npm run verify:release` (`tutor-qa-fHGoQk`): **exitCode 0** — `standard` **58/58 PASS**, `reverse` (seed `1220`) **58/58 PASS**, `ci`, `clean-build`, `clean-http`, `seeds-import-api`, `manual` (20 vòng), `bench`, `algorithm`, `viewport` đều PASS, 0 fail/skip/todo/gaps.
- Quét `dist/` (21 tệp tĩnh): **0** prompt vận hành rò rỉ; `CONVERTER_MASTER_PROMPT` chỉ xuất hiện 1 lần tại `dist/digitizer-engine.js`.
- `Vocab Studio`: khi thiếu cấu hình prompt hoặc lỗi AI, `gradeTier2Semantic` trả `needs_manual_check` (không chấm `0`, không hạ thành thạo, không ghi Sổ tay sai).
