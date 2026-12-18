# Tasks: Trang làm bài thi cho học viên (phòng thi)

| Thuộc tính | Giá trị |
| --- | --- |
| Trạng thái | Đang làm |
| Thiết kế | [docs/superpowers/specs/2026-12-18-phong-thi-design.md](../superpowers/specs/2026-12-18-phong-thi-design.md) |
| Yêu cầu | CB-03 đến CB-06, CB-09 đến CB-13, PF-04, PF-06, PF-12 ([spec](../spec/yeu-cau-ban-dau.md)) |

## Phạm vi

- Học viên làm đề đã xuất bản ở chế độ chỉ Reading (Part 5–7, 100 câu, 75 phút) trước; full test khi có audio.
- Bản chụp đề khi xuất bản, lượt làm và đáp án theo từng câu, chấm điểm ước tính, kết quả, xem lại, lịch sử.

Ký hiệu phần: **BE** backend, **FE** web, **Docs** tài liệu.

## Danh sách task

- [x] **ROOM-01** (Docs) Thiết kế, file task, scope `exam-room` trong quy ước Git.
  - Xong khi: tài liệu nằm trên `main`. ([#29](https://github.com/nguyenhuyhoang241298/tox/pull/29))
- [x] **ROOM-02** (BE) Bảng `exam_version`, bản chụp khi xuất bản (và tạo ở lượt đầu cho đề xuất bản trước đó), hàm
  `toStudentExam`.
  - Xong khi: test chứng minh nội dung cho học viên không có đáp án, giải thích, kịch bản, extras; Part 1–2 không có
    chữ lựa chọn; sửa đề sau khi xuất bản không đổi bản chụp. ([#30](https://github.com/nguyenhuyhoang241298/tox/pull/30))
- [x] **ROOM-03** (BE) Bảng `attempt`, `attempt_answer`; `GET /exams`, `GET /exams/:id`, `POST /attempts`,
  `GET /attempts/:id`, `PATCH /attempts/:id/answers`; seed đề mẫu.
  - Xong khi: test lưu đáp án gửi lại không lỗi, quá hạn bị chặn (409), lượt của người khác 404, chỉ một lượt dở mỗi đề.
    ([#31](https://github.com/nguyenhuyhoang241298/tox/pull/31))
- [x] **ROOM-04** (BE) Bảng quy đổi ước tính, `POST /attempts/:id/submit`, tự nộp khi quá hạn, `result`, `review`,
  `GET /attempts`.
  - Xong khi: test chấm đúng, nộp hai lần không đổi kết quả, chưa nộp thì không xem được đáp án.
    ([#32](https://github.com/nguyenhuyhoang241298/tox/pull/32))
- [x] **ROOM-05** (FE) Kho đề `/tests`, trang giới thiệu đề, bắt đầu / làm tiếp.
  - Xong khi: bấm "Bắt đầu" hai lần chỉ tạo một lượt (test). Phòng thi `/attempts/:id` tạm là trang "sắp ra mắt"
    tới ROOM-06. ([#33](https://github.com/nguyenhuyhoang241298/tox/pull/33))
- [x] **ROOM-06** (FE) Phòng thi chế độ Reading: câu hỏi, chia đôi Part 6–7, điều hướng, đánh dấu, đồng hồ, tự lưu,
  nộp và tự nộp, bàn phím, màn hình 360px.
  - Xong khi: test tải lại trang giữ đáp án, mất mạng rồi có mạng gửi tiếp, hết giờ tự nộp. Trang kết quả
    `/attempts/:id/result` tạm là trang "sắp ra mắt" tới ROOM-07.
    ([#34](https://github.com/nguyenhuyhoang241298/tox/pull/34))
- [x] **ROOM-07** (FE) Trang kết quả, xem lại, lịch sử.
  - Xong khi: xem lại hiện đúng/sai không chỉ bằng màu (DESIGN.md), lịch sử mở được lượt cũ.
    ([#35](https://github.com/nguyenhuyhoang241298/tox/pull/35))
- [ ] **ROOM-08** (BE + FE) Phần nghe, full test 200 câu, `AudioPlayer` chế độ thi.
  - Phụ thuộc: audio thật (Azure AI Speech + object storage).

## Lịch sử thay đổi

| Ngày | Thay đổi |
| --- | --- |
| 18/12/2026 | Tạo file; người dùng chọn mở chế độ chỉ Reading trước |
| 18/12/2026 | Người dùng đồng ý tự merge từng PR khi CI xanh |
