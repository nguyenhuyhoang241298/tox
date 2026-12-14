# Tasks: Trang admin tạo đề thi (CMS đề thi)

| Thuộc tính | Giá trị |
| --- | --- |
| Trạng thái | Đang làm |
| Thiết kế | [docs/superpowers/specs/2026-12-14-cms-tao-de-thi-design.md](../superpowers/specs/2026-12-14-cms-tao-de-thi-design.md) |
| Yêu cầu | CB-14 (CMS đề), PF-06, PF-12 ([spec](../spec/yeu-cau-ban-dau.md)) |

## Phạm vi

- Vai trò `editor` / `reviewer` / `admin`, API quản trị đề thi dưới `/api/v1/admin/exams`.
- Soạn đề 200 câu theo blueprint 7 Part, form riêng từng Part, kiểm tra tự động, quy trình nháp → duyệt → xuất bản.
- Kịch bản audio phần nghe kiểu ETS (lời dẫn, khoảng lặng 3/5/8/12 giây), ước lượng thời lượng, gán giọng; adapter TTS
  chưa gọi nhà cung cấp thật.

Ký hiệu phần: **BE** backend, **FE** web, **Docs** tài liệu.

## Danh sách task

- [x] **EXAM-01** (Docs) Thiết kế, file task, scope `exam` trong quy ước Git.
  - Xong khi: tài liệu nằm trên `main`. ([#21](https://github.com/nguyenhuyhoang241298/tox/pull/21))
- [x] **EXAM-02** (BE) Cột `user.role` (`student` mặc định, `editor`, `reviewer`, `admin`; không sửa được qua
  `update-user`), middleware `requireRole`, script `setUserRole`.
  - Xong khi: test chứng minh học viên bị 403, người dùng không tự đổi được vai trò, script đổi được vai trò.
    ([#22](https://github.com/nguyenhuyhoang241298/tox/pull/22))
- [x] **EXAM-03** (BE) Blueprint, model Zod nội dung từng Part, validator đề.
  - Xong khi: test cho từng quy tắc lỗi/cảnh báo ở mục 4 của thiết kế.
    ([#23](https://github.com/nguyenhuyhoang241298/tox/pull/23))
- [x] **EXAM-04** (BE) Bảng `exam`, `question_group`, `exam_item`, `question` (migration chỉ thêm), API quản trị đề thi.
  - Xong khi: test tích hợp cho CRUD, phân quyền, chuyển trạng thái, xuất bản bị chặn khi còn lỗi.
    ([#24](https://github.com/nguyenhuyhoang241298/tox/pull/24))
- [x] **EXAM-05** (FE) Vai trò trong session, `RequireRole`, menu Quản trị, trang danh sách và tạo đề.
  - Xong khi: học viên không thấy menu và bị chặn ở `/admin/*`; tạo đề chỉ gửi một request khi bấm hai lần.
    ([#25](https://github.com/nguyenhuyhoang241298/tox/pull/25))
- [x] **EXAM-06** (FE) Trình sửa đề: tổng quan Part, báo cáo kiểm tra, chuyển trạng thái, form Part 5–7.
  - Xong khi: thêm/sửa/xóa/sắp xếp nhóm Part 5–7 và xuất bản được một đề hợp lệ (test).
    ([#26](https://github.com/nguyenhuyhoang241298/tox/pull/26))
- [x] **EXAM-07** (FE) Form Part 1–4 (người nói, accent, lượt thoại, đồ họa, ảnh, câu hàm ý).
  - Xong khi: thêm/sửa nhóm Part 1–4 có test.
    ([#27](https://github.com/nguyenhuyhoang241298/tox/pull/27))
- [x] **EXAM-08** (BE + FE) Kịch bản audio, thời lượng ước lượng, bảng gán giọng, interface TTS + stub.
  - Xong khi: kịch bản đúng khoảng lặng của từng Part (test), web hiển thị kịch bản và tổng thời lượng.
    ([#28](https://github.com/nguyenhuyhoang241298/tox/pull/28))

## Việc phụ thuộc / còn lại

- Sau khi EXAM-02 lên production: cấp vai trò `admin` cho tài khoản của bạn (lệnh ở mục 10 của thiết kế).
- Audio thật cần tài khoản TTS (Azure AI Speech) và object storage; ảnh Part 1 tạm là URL.
- Sinh câu bằng LLM, LLM giải mù, ngân hàng câu hỏi dùng lại, pilot và phân tích item: giai đoạn sau.

## Lịch sử thay đổi

| Ngày | Thay đổi |
| --- | --- |
| 14/12/2026 | Tạo file |
