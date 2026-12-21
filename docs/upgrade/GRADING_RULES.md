# Quy tắc v1 • Mốc 0a
Giữ nguyên điểm cũ và quyền hiện hành.
| Mã | Quy tắc và kết quả phải kiểm tra |
|---|---|
| RULE-BLANK | Câu hợp lệ bị bỏ trống là blank, không được điểm, không chờ chấm. Phân biệt 0 và false với bỏ trống. Câu thiếu đáp án chuẩn bắt buộc là lỗi đề, không tự cho đúng hoặc âm thầm loại khỏi mẫu số |
| RULE-MCQ | So tập ID lựa chọn hợp lệ với tập đúng. Chọn đơn đúng một, chọn nhiều phải khớp toàn bộ, thứ tự không quan trọng. Từ chối ID lặp, sai phạm vi hoặc không thuộc câu |
| RULE-TF (D5) | Mặc định một nhóm chỉ đạt điểm khi đúng đủ các ý. Câu đã trả lời một phần không coi là bỏ trống cả nhóm. Chỉ chấm điểm từng ý khi có cấu hình rõ. Ví dụ chế độ tỷ lệ đều cho 3/4 điểm khi đúng 3/4 ý. Bảng 0 / 0,1 / 0,25 / 0,5 / 1 trong scoreTfGroup2025 là một chính sách riêng cho 4 ý, chỉ dùng khi đề xác định, không suy ra chỉ từ tên TF_GROUP |
| RULE-SA | Ưu tiên mảng acceptedAnswers. Với answerText cũ, giữ trọn chuỗi làm một đáp án, chuẩn hóa Unicode NFC và khoảng trắng ngoài. Không tự tách /, dấu chấm phẩy hoặc ký hiệu khác. Chỉ tách phương án khi định dạng cũ có khai báo rõ. Giữ nguyên nguồn và báo cần duyệt nếu mơ hồ. Không tùy tiện bỏ dấu, đổi hoa thường hoặc xóa dấu câu |
| RULE-NUM | Chỉ áp dụng khi khai báo kiểu số. So phân số hợp lệ bằng giá trị chính xác, chấp nhận 1/2, 0.5 và 0,5 tương đương. Từ chối mẫu 0. Không tự thêm dung sai. Với đáp án văn bản 1/2 chỉ nhận đúng dạng đã khai báo |
| RULE-ORD | So dãy ID theo đúng thứ tự, đủ phần tử, không lặp hoặc thêm. Bảo toàn dữ liệu cũ dạng chữ khi chưa có ánh xạ rõ. Không đoán thứ tự đúng từ danh sách đã đảo |
| RULE-ESSAY | Bài tự luận có nội dung ở trạng thái pending đến khi chấm tay, không tự tính đúng hoặc sai. Hiện điểm đã chấm trên tổng điểm các câu đã chấm và số câu chờ. Nếu toàn bộ chờ thì chưa có điểm. Không dùng điểm tạm cho xếp hạng, chọn điểm cao nhất, email kết quả cuối hoặc nhận xét tự động. Với tự học không có giáo viên, giữ câu trả lời để tự đối chiếu, ghi rõ phần chưa chấm, không giả điểm cuối |
| RULE-ROUND (D1) | Lưu điểm đạt và tổng tối đa theo đơn vị chính xác, giữ trọng số. Tính thang 10 từ tổng, làm tròn nửa lên một lần ở bước hiển thị với 2 chữ số thập phân cho kết quả mới. Không dùng điểm đã làm tròn để xếp hạng. Bản cũ chỉ có 6,7 giữ nguyên giá trị gốc, không suy diễn thành 6,67 |
| RULE-RESULT | Sau khi giáo viên chấm, cập nhật cùng lượt, đồng bộ sổ điểm, lịch sử, phiếu và thông báo theo quyền. first lấy đúng lượt đầu, highest chọn điểm cuối cao nhất trong các lượt đã chấm, hòa lấy lượt sớm hơn. Ghi rõ còn lượt chờ và tính lại khi chấm xong. Một bản sửa điểm phải có lịch sử và không sinh thêm lượt làm |

**Ma trận chế độ (D4).** Trong GRADING_RULES ghi từng ô có áp dụng, điều kiện gói, thời điểm hiển thị đáp án, quyền sửa, đảo câu/lựa chọn, đồng hồ, xem lại, số lượt và test tương ứng. Không tự bật một tính năng vốn chỉ có ở chế độ khác.

| Chế độ | Quy tắc tối thiểu |
|---|---|
| Ôn tập | Phản hồi theo thiết lập sau xác nhận từng câu, khóa câu đã chấm, lưu tiến độ ôn |
| Thi thử | Sửa khi còn giờ và chưa nộp, không tiết lộ đáp án trong lúc thi, tổng kết sau nộp theo cấu hình |
| Studio | Tuân thủ lobby và quyền gói, phân biệt không giới hạn, đồng hồ từng câu và số giây đồng nhất. Không cộng thưởng trò chơi vào điểm học tập |
| LMS | Server áp dụng cấu hình bài giao. Giữ immediate sau khi nộp hợp lệ và after_deadline chỉ sau hạn lớp, không mở sớm khi vào bằng link xem lại. Áp dụng cùng chính sách cho phản hồi API, UI, báo cáo và email. Tách quyền giáo viên và người học |

## Ánh xạ ca tự động

| Chế độ | Điều kiện, sửa, trộn, thời hạn và xem | Bằng chứng và giới hạn |
|---|---|---|
| Ôn tập | Chọn bộ hoặc mở lại tiến độ. Sửa trước xác nhận. Không có hạn chung. Giữ bản câu đã chuẩn bị. | learn đảo thứ tự 30 câu, trộn phương án và phục hồi câu 13 sau chuyển máy. play so điểm các mẫu cùng Studio và Thi |
| Thi thử | Bronze trở lên theo bảng quyền. Chọn ngẫu nhiên hoặc chia chặng. Sửa trước hạn, không phản hồi đúng sai trong khi thi. Hạn tuyệt đối theo trình duyệt. | editor Q08 kiểm tra một lịch sử khi hết giờ, regression kiểm tra bỏ trống |
| Studio | Đảo câu, lựa chọn, streak và cứu vớt theo studioAdv. Chọn hết, ngẫu nhiên hay phiên. Mỗi câu theo cấu hình, cùng số giây cho từng câu hoặc không giới hạn. Khóa sau xác nhận. Khi tắt đáp án ẩn giải thích và phản hồi, không mở chi tiết. Khi bật, còn phụ thuộc cờ giải thích và xem lại. | editor Q06–09, studio và stress. Tối đa 3 câu cứu vớt. Không cộng hai lần vào tổng. Giữ lần đầu và thay kết quả khi sửa đúng |
| LMS | Mã giao và danh sách học sinh được chốt. Trả đề không kèm đáp án, dùng giờ server. Xem ngay sau nộp hoặc sau hạn. Giới hạn lượt theo maxAttempts. Tự luận có nội dung phải chờ giáo viên. | lms, faults và classroom. core và lms kiểm tra first, highest, bằng điểm và chấm lại. classroom kiểm tra QR, bài A, phiếu và một sự kiện mail |

Bảng là phạm vi đã triển khai và điểm cần thử thêm. Các quy tắc ở đầu tệp là chuẩn kỳ vọng. Không dùng ca đã qua ở một chế độ để xác nhận chế độ khác.

## Chọn lượt và quyền xem

Với first lấy số lượt đầu theo thứ tự đã cấp, kể cả khi đang chờ. Với highest chỉ chọn lượt đã có điểm cuối, so tỷ lệ chính xác trước làm tròn, hòa thì ưu tiên lượt sớm hơn. Bản ghi cũ chỉ có score10 giữ nguyên độ chính xác đã lưu. Retry cùng ID, hash và nội dung trả cùng kết quả theo quyền tại thời điểm xem. Một lượt khác cần xác nhận mới, số lượt dương là trần, 0 là không giới hạn. Khi có cả hai hạn, lấy mốc sớm hơn. API từ chối trước giờ mở và sau hạn, ngoại trừ tra cứu lượt cũ hoặc chốt nháp đã nhận. Kết quả thiếu điểm tự luận chưa tạo sự kiện gửi phiếu. Dùng mock kiểm tra email, không gửi thư thật.
