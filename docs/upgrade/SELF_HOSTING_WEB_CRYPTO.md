# Web Crypto và môi trường HTTP khi tự host AI Tutor

Để bảo đảm tính toàn vẹn của chỉ dẫn AI tải từ `/api/ai/runtime-prompts`, trình duyệt bắt buộc xác minh mã băm **SHA-256** bằng **Web Crypto API** (`crypto.subtle.digest`) trước khi gửi yêu cầu đến mô hình. Ứng dụng **không** bỏ qua kiểm tra SHA-256 và **không** tự cài thuật toán băm thay thế bằng JavaScript thuần.

## 1. Bảng hành vi theo môi trường truy cập

| Môi trường | Secure Context | `crypto.subtle.digest` | Tính năng AI (BYOK) | Nhập Markdown cục bộ (0 AI) |
|---|---|---|---|---|
| HTTPS (`https://ai-tutor.phamduchieu.site`, domain có TLS) | Có | Khả dụng | Hoạt động bình thường | Hoạt động bình thường |
| `http://localhost:<port>` | Có | Khả dụng | Hoạt động bình thường | Hoạt động bình thường |
| `http://127.0.0.1:<port>` | Có | Khả dụng | Hoạt động bình thường | Hoạt động bình thường |
| HTTP thường qua IP LAN / domain không TLS (ví dụ `http://192.168.1.x:<port>`) | Không | **Không khả dụng** (`undefined`) | Bị chặn an toàn với mã `PROMPT_VERIFY_UNAVAILABLE` (0 lời gọi AI) | **Hoạt động bình thường** |

## 2. Hành vi an toàn khi thiếu Web Crypto

- `AI_PROVIDERS_CONFIG.verifyTemplate(data)` ném lỗi có mã `PROMPT_VERIFY_UNAVAILABLE` và thông báo rõ hướng dẫn mở bằng **HTTPS**, `localhost` hoặc `127.0.0.1`.
- **Converter**: Dừng ngay, không thử lại các API Key khác với template chưa xác minh, không gửi request tới nhà cung cấp AI. Người dùng vẫn có thể dán, chọn tệp hoặc kéo thả `.md` để chuyển đổi đề trực tiếp mà không gọi AI.
- **Vocab Studio**: `gradeTier2Semantic` trả về trạng thái `needs_manual_check` với `score: null` và thông báo rõ nguyên nhân (không chấm `0`, không hạ mức thành thạo, không ghi vào Sổ tay sai).

## 3. Khuyến nghị tự host

- Trên máy cá nhân: truy cập qua `http://localhost:<port>` hoặc `http://127.0.0.1:<port>`.
- Khi truy cập từ điện thoại hoặc máy khác trong mạng nội bộ / Internet: cấu hình reverse proxy có chứng chỉ TLS (HTTPS) hoặc dùng đường hầm HTTPS hợp lệ thay vì mở HTTP trần.

## 4. Phân biệt kiểm tra mô phỏng và trình duyệt thực

- **Mô phỏng tự động** (trong bộ test Node/Playwright): kiểm tra nhánh không có `crypto.subtle` bằng cách tạm ẩn `crypto.subtle` trong ngữ cảnh cô lập để xác minh mã lỗi `PROMPT_VERIFY_UNAVAILABLE`, `0` lời gọi AI và chức năng Markdown cục bộ vẫn đạt.
- **Trình duyệt thực**: cần xác nhận riêng khi tự host qua địa chỉ LAN HTTP thực tế vì hành vi chính sách Secure Context có thể khác nhau giữa các phiên bản trình duyệt và cờ cấu hình hệ điều hành.
