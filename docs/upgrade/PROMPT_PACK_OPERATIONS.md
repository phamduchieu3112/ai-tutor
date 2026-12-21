# Vận hành và nâng cấp an toàn gói chỉ dẫn (Prompt Pack v1)

Tài liệu này mô tả thứ tự triển khai tương thích ngược khi bảo trì hoặc nâng cấp gói chỉ dẫn ngoài Git cho AI Tutor. Không lưu nội dung prompt riêng tư trong kho mã nguồn, log hoặc tài liệu công khai.

## 1. Hợp đồng hiện hành (`v1`)

Gói `v1` bắt buộc gồm đúng **10 tác vụ**:
- **9 tác vụ client được phép tải** qua `GET /api/ai/runtime-prompts?task=<taskId>`:
  1. `converter.chunk_user`
  2. `converter.ocr_fallback`
  3. `converter.explain`
  4. `converter.solve_missing`
  5. `converter.double_check`
  6. `converter.schema_hint`
  7. `vocab.grade_semantic`
  8. `vocab.enrich`
  9. `converter_html.ocr_and_solve`
- **1 tác vụ chỉ dùng trên server** (`clientAllowed: false` hoặc không đặt `true`):
  10. `proxy.security_guard`

Endpoint công khai `GET /api/ai/runtime-prompts` (không có `?task=`) chỉ trả metadata (`packVersion`, `sha256`, `promptCount`, `availableTasks`) với header `Cache-Control: private, no-store`.

## 2. Thứ tự ưu tiên nguồn nạp (`lib/prompt-store.js`)

1. `AI_TUTOR_PROMPTS_FILE` (dùng cho dev cục bộ và kiểm thử cô lập)
2. Upstash KV / Vercel KV (`aitutor:private_prompts:v1`)
3. Supabase `public.private_ai_prompts` (Service Role + `FORCE RLS`)

Mọi nguồn đều phải qua `verifyPackIntegrity`: đúng `packVersion === "v1"`, đủ đúng 10 tác vụ, `proxy.security_guard` không được phép trả cho client, khớp SHA-256 từng tác vụ (nếu khai báo) và khớp `packSha256` chuẩn hóa.

## 3. Quy trình nâng cấp an toàn (Expand-First)

Không thay đổi trực tiếp gói trên production trước khi mã nguồn tương thích đã lên sóng:

1. **Chuẩn bị mã hỗ trợ tương thích trước**: Nếu tương lai cần thêm tác vụ thứ 11 hoặc mở `v2`, trước tiên phải cập nhật `SUPPORTED_PROMPT_TASKS`, bộ kiểm tra trong `lib/prompt-store.js`, và các test tương ứng để chấp nhận song song cấu trúc cũ và mới.
2. **Kiểm chứng cô lập**: Dùng `AI_TUTOR_PROMPTS_FILE` trỏ tới bản sao gói thử trong tiến trình cục bộ riêng. Chạy kiểm tra đầy đủ các tình huống: đủ 10 tác vụ, thiếu tác vụ, thừa tác vụ, sai hash, sai schema, phiên bản lạ, hết hạn cache (`_clearCache()`), fallback từ KV sang Supabase và quay lui.
3. **Triển khai mã nguồn trước, đổi gói sau**: Chờ deployment web ổn định, xác nhận `/api/health` trả `200`, sau đó mới chuyển gói mới trong kho riêng.
4. **Giám sát metadata sau khi đổi**: Kiểm tra `GET /api/ai/runtime-prompts` xác nhận `ok: true`, `packVersion`, `promptCount`, `availableTasks`, và `sha256` khớp bản dự kiến (không in nội dung template vào log).

## 4. Phục hồi (Rollback)

- Lưu giữ bản sao gói `v1` tốt đã xác minh SHA-256 trong kho riêng có kiểm soát quyền truy cập (ACL hạn chế).
- Khi gói mới gây lỗi `503` (`PROMPT_PACK_*`, `PROMPT_VERSION_MISMATCH`, `PROMPT_TEMPLATE_*`), hoàn tác giá trị gói trong KV / Supabase về bản `v1` tốt đã biết.
- Cache trên bộ nhớ mỗi instance serverless có TTL 5 phút (`CACHE_TTL_MS = 5 * 60 * 1000`); sau khi hoàn tác kho, các instance sẽ tự nạp lại bản tốt khi hết TTL hoặc sau khi tái triển khai. Không tắt kiểm tra hash hoặc bỏ `proxy.security_guard` để ép chạy tiếp.
