# Thiết kế: Trang admin tạo đề thi (CMS đề thi)

| Thuộc tính | Giá trị |
| --- | --- |
| Ngày | 14/12/2026 |
| Task | EXAM-01 → EXAM-08 ([docs/tasks/exam.md](../../tasks/exam.md)) |
| Liên quan spec | [yeu-cau-ban-dau.md](../../spec/yeu-cau-ban-dau.md) CB-14 (CMS), PF-06, PF-12; [kiến trúc v1](../../architecture/v1.md) mục 3.2–3.3 |
| Nguồn đặc tả đề | Tài liệu nghiên cứu "Xây dựng đề thi TOEIC bằng AI cho TOX" (người dùng gửi 14/12/2026): cấu trúc 7 Part, kịch bản audio kiểu ETS, accent, nguyên tắc ra đề, cấu trúc dữ liệu gợi ý |
| Trạng thái | Đang triển khai |

## 1. Mục đích

Đội nội dung cần một trang quản trị trong TOX để **soạn một đề TOEIC Listening & Reading đúng đặc tả** (200 câu,
7 Part), kiểm tra tự động theo các quy tắc ra đề, rồi đưa đề qua quy trình nháp → duyệt → xuất bản. Đề AI hay đề tự
viết đều đi qua cùng một chỗ: trang này là "nguồn sự thật" cho nội dung, validator và (sau này) bộ lắp ráp audio.

Người dùng giao toàn bộ việc thiết kế và chia bước cho agent (không cần duyệt từng bước), nên mọi lựa chọn dưới đây
là **quyết định của agent**, ghi lý do để sửa được sau.

**Mục tiêu**

- Người có vai trò `editor`, `reviewer` hoặc `admin` thấy mục **Quản trị › Đề thi** trong thanh bên; học viên không
  thấy và không gọi được API quản trị (403).
- Tạo đề (tiêu đề, mô tả), xem đề theo 7 Part với tiến độ "đã có / cần có" theo blueprint (6/25/39/30/30/16/54).
- Thêm, sửa, xóa, sắp xếp **nhóm câu** trong từng Part bằng form riêng cho từng Part:
  - Part 1: ảnh (URL + nguồn + giấy phép + mô tả), 4 câu mô tả A–D, giọng đọc.
  - Part 2: câu kích hoạt + 3 phản hồi A–C, giọng người hỏi ≠ người đáp, loại bẫy cho từng phản hồi sai.
  - Part 3: hội thoại 2–3 người (vai, giới, accent), các lượt thoại, câu trích hàm ý, đồ họa, 3 câu hỏi.
  - Part 4: bài nói 1 người, loại bài nói, đồ họa, 3 câu hỏi.
  - Part 5: câu điền chỗ trống + 4 lựa chọn.
  - Part 6: một văn bản có 4 chỗ trống (1 chỗ chèn câu) + 4 câu hỏi.
  - Part 7: 1 văn bản (2–4 câu hỏi) hoặc bộ 2–3 văn bản (5 câu hỏi).
- Mỗi câu hỏi có: đáp án, giải thích tiếng Việt, độ khó mục tiêu, tag năng lực (skillTag), lý do sai của đáp án
  nhiễu (trapType / rationale).
- **Báo cáo kiểm tra** (validator) cho cả đề: lỗi chặn xuất bản và cảnh báo, chỉ rõ Part / câu.
- Quy trình trạng thái: `draft` → `review` → `published`, trả về `draft` được; chỉ đề không có lỗi mới xuất bản.
- **Kịch bản audio** phần nghe dựng tự động theo script mẫu kiểu ETS (lời dẫn, số câu, khoảng lặng 3/5/8/12 giây),
  có ước lượng thời lượng (mục tiêu 44–46 phút) và bảng gán giọng theo accent; adapter TTS là interface, chưa gọi
  nhà cung cấp thật.

**Không làm (giai đoạn này)**

- Tạo file audio thật (gọi Azure/ElevenLabs), ghép ffmpeg, đo ASR/WER: chỉ có interface + stub + kịch bản. Cần tài
  khoản và object storage (R2/S3) trước.
- Tải ảnh/audio lên object storage, signed URL (module `media`): Part 1 tạm nhập URL ảnh.
- Sinh câu hỏi bằng LLM, "LLM giải mù" để kiểm tra đáp án duy nhất: để sau, khi có ngân sách và prompt đã duyệt.
- Ngân hàng câu hỏi dùng lại giữa nhiều đề (thêm nhóm có sẵn vào đề khác): schema đã sẵn (bảng nối), UI để sau.
- Phòng thi cho học viên, chấm điểm, pilot / phân tích item (p-value, point-biserial).
- Quản lý người dùng trong UI (cấp vai trò): tạm dùng script dòng lệnh.

**Thất bại dù chạy được nếu:**

- Học viên (hoặc khách) đọc được đáp án, đề nháp hay gọi được API quản trị.
- Người dùng tự nâng vai trò của mình qua `update-user` của Better Auth.
- Xuất bản được đề thiếu câu, sai số câu theo Part hay có câu không có đáp án hợp lệ.
- Merge một bước làm backend production không khởi động (biến môi trường bắt buộc mới, migration phá dữ liệu).
- Chứa nội dung, câu chữ hay audio của ETS; dùng chữ "TOEIC" sai hướng dẫn thương hiệu.

## 2. Hướng tiếp cận

### 2.1 Lưu nội dung đề

| Hướng | Đánh đổi | Kết quả |
| --- | --- | --- |
| **A. Bảng `exam`, `question_group`, `exam_item` (nối đề ↔ nhóm) và `question`; phần riêng của từng Part (kịch bản, văn bản, ảnh, đồ họa, giọng) là cột `content` JSONB kiểm tra bằng Zod theo Part** | Đúng mô hình kiến trúc v1 (tách Question khỏi Test, PF-12): câu hỏi có id ổn định cho `attempt_answer` sau này, dùng lại nhóm giữa nhiều đề được. Phần linh hoạt không cần migration mỗi khi thêm trường. Kiểu dữ liệu JSONB phải giữ bằng Zod. | **Chọn** |
| B. Một bảng `exam` với toàn bộ đề là một JSON | Nhanh nhất; nhưng không có id câu hỏi, khó thống kê theo câu, sửa đồng thời dễ ghi đè cả đề. | Loại |
| C. Chuẩn hóa hết (bảng speaker, turn, choice, passage…) | Truy vấn SQL đẹp; nhưng hơn chục bảng, mỗi trường mới là một migration, form phức tạp. | Loại |

Đáp án và lựa chọn nằm trên `question` (`options` JSONB `{A,B,C,D}` hoặc `{A,B,C}`, `answer` text) thay cho bảng
`choice` riêng của kiến trúc v1: lựa chọn không bao giờ dùng lại riêng lẻ, nên một bảng thêm chỉ làm form và API phức
tạp hơn (quyết định của agent; ghi lại trong kiến trúc).

### 2.2 Phân quyền

| Hướng | Đánh đổi | Kết quả |
| --- | --- | --- |
| **A. Cột `role` trên `user` (additionalField Better Auth, `input: false`) + middleware `requireRole` ở backend; cấp vai trò bằng script** | Session mang sẵn vai trò nên web ẩn/hiện menu không cần thêm API. `input: false` chặn tự nâng quyền. Chưa có UI cấp quyền. | **Chọn** |
| B. Plugin `admin` của Better Auth | Có sẵn ban/impersonate, nhưng thêm nhiều endpoint và bảng cột không dùng, và chỉ hiểu `admin`/`user` nên vẫn phải tự làm editor/reviewer. | Loại |
| C. Danh sách email admin trong biến môi trường | Không cần migration; nhưng đổi người là phải sửa VPS và khởi động lại, không có editor/reviewer. | Loại |

Vai trò: `student` (mặc định), `editor`, `reviewer`, `admin` (theo RBAC kiến trúc v1; `premium` là gói cước, không
phải vai trò, để cho phần thanh toán). Quyền:

| Hành động | editor | reviewer | admin |
| --- | --- | --- | --- |
| Xem danh sách, đọc đề (kể cả đáp án) | ✓ | ✓ | ✓ |
| Tạo đề, sửa đề ở `draft`, thêm/sửa/xóa nhóm câu | ✓ | ✓ | ✓ |
| Gửi duyệt (`draft` → `review`) | ✓ | ✓ | ✓ |
| Trả về nháp, xuất bản (`review` → `draft` / `published`) | | ✓ | ✓ |
| Gỡ xuất bản (`published` → `draft`), xóa đề | | | ✓ |

Đề ở `review` hoặc `published` chỉ đọc; muốn sửa phải trả về `draft`.

### 2.3 Validator

Một bộ hàm thuần (không DB) ở backend `api/exams/validation/`, nhận đề đã đọc ra và trả danh sách
`{ severity: "error" | "warning", code, message (tiếng Việt), part?, groupId?, questionNumber? }`. API trả báo cáo;
web chỉ hiển thị (không tự tính lại) để một chỗ duy nhất giữ quy tắc. Form ở web vẫn kiểm tra cơ bản (bắt buộc,
độ dài) bằng Zod để báo lỗi ngay.

### 2.4 Audio

Kịch bản audio là hàm thuần dựng danh sách đoạn `{ kind: "speech" | "silence", speaker, text, durationMs }` từ
đề, theo đúng script mẫu (mục 4). Thời lượng lời nói ước lượng theo số từ / WPM mục tiêu của từng Part. Interface
`TtsProvider { synthesize(text, voice) }` với `StubTtsProvider` (trả lỗi "chưa cấu hình"); bảng gán giọng mặc định
theo Azure (4 accent × 2 giới). Gọi nhà cung cấp thật là bước sau.

## 3. Blueprint (nguồn sự thật, `backend/src/api/exams/blueprint.ts`)

| Part | Kỹ năng | Câu | Nhóm | Câu/nhóm | Số lựa chọn | Đánh số |
| --- | --- | --- | --- | --- | --- | --- |
| 1 Photographs | Listening | 6 | 6 | 1 | 4 (A–D, chỉ đọc) | 1–6 |
| 2 Question-Response | Listening | 25 | 25 | 1 | 3 (A–C) | 7–31 |
| 3 Conversations | Listening | 39 | 13 | 3 | 4 | 32–70 |
| 4 Talks | Listening | 30 | 10 | 3 | 4 | 71–100 |
| 5 Incomplete Sentences | Reading | 30 | 30 | 1 | 4 | 101–130 |
| 6 Text Completion | Reading | 16 | 4 | 4 | 4 | 131–146 |
| 7 Single Passages | Reading | 29 | 10 | 2–4 | 4 | 147–175 |
| 7 Multiple Passages | Reading | 25 | 5 | 5 | 4 | 176–200 |

Số câu được **tính** từ thứ tự Part → nhóm → câu, không lưu, nên sắp xếp lại không phải đánh số tay.

Khoảng lặng (ms): ví dụ Part 1 3.000; sau mỗi câu Part 1–2 5.000; sau câu hỏi Part 3–4 8.000; câu đồ họa 12.000;
"Go on to the next page." 5.000. Khoảng giữa các lượt thoại 400 (khuyến nghị 300–600).

Accent: `Am`, `Br`, `Cn`, `Au`; giới `M`, `W`; mã giọng như ETS: `W-Am`, `M-Cn`… Người dẫn `N` (giọng Mỹ trung tính,
cố định cả đề).

Mục tiêu độ dài / tốc độ (khuyến nghị, không phải số chính thức của ETS): câu mô tả Part 1 5–10 từ; Part 2 câu kích
hoạt 5–12 từ, phản hồi 3–10 từ; Part 3–4 90–115 từ; Part 3 4–8 lượt thoại. WPM: P1 160, P2 170, P3 182, P4 170.

## 4. Validator: quy tắc

**Lỗi (chặn xuất bản)**

- Số nhóm và số câu từng Part khác blueprint; Part 7 phải đủ 10 bộ đơn (29 câu) và 5 bộ đôi/ba (25 câu).
- Câu hỏi thiếu lựa chọn, lựa chọn rỗng hoặc trùng nhau, số lựa chọn sai (Part 2 = 3, còn lại = 4), đáp án không
  thuộc các lựa chọn.
- Part 1 thiếu ảnh; Part 2 người hỏi và người đáp cùng mã giọng; Part 3 không có 2–3 người nói, Part 4 không đúng 1.
- Lượt thoại gán cho vai không có trong danh sách người nói.
- Câu hỏi hàm ý: câu trích không xuất hiện **nguyên văn** trong kịch bản / văn bản.
- Câu hỏi đồ họa nhưng nhóm không có đồ họa.
- Part 6: văn bản không có đủ 4 chỗ trống được đánh dấu (`{{1}}`…`{{4}}` theo thứ tự); Part 7 bộ đơn có 1 văn bản và 2–4 câu, bộ đôi/ba có 2–3
  văn bản và 5 câu.

**Cảnh báo**

- Độ dài ngoài khoảng khuyến nghị (mục 3); số lượt thoại Part 3 ngoài 4–8.
- Độ dài các lựa chọn chênh nhau quá 30% (so với lựa chọn dài nhất) hoặc đáp án đúng luôn dài nhất trong Part.
- Phân bố đáp án: một chữ cái dưới 15% hoặc trên 35% (Part 2: 20–47%); hơn 3 câu liền cùng đáp án.
- Part 3 không có bộ 3 người; Part 3/Part 4 không có câu đồ họa hoặc câu hàm ý.
- Phần nghe thiếu một trong 4 accent; tỉ lệ nam/nữ lệch quá 70/30.
- Thiếu giải thích tiếng Việt; Part 2 có ít hơn 30% đáp án đúng là phản hồi gián tiếp (khi đã gắn tag).
- Thời lượng phần nghe ước lượng ngoài 44–46 phút (chỉ khi đủ 100 câu nghe).
- Câu chữ có "TOEIC" mà không có "®" ở tiêu đề / mô tả đề.

## 5. Dữ liệu

```
exam            id, title, description, status (draft|review|published), created_by → user,
                created_at, updated_at, published_at
question_group  id, part (1–7), set_type, content jsonb, created_by, created_at, updated_at
exam_item       exam_id → exam (cascade), group_id → question_group (cascade), position; PK (exam_id, group_id)
question        id, group_id → question_group (cascade), position, stem, options jsonb, answer,
                difficulty (easy|medium|hard), skill_tag, explanation_vi, extras jsonb
                (trapTypes, distractorRationale, evidence, isGraphic, implicationQuote, isIndirect)
```

`set_type`: `photo` (P1), `question_response` (P2), `conversation` / `conversation_three_speakers` (P3),
`talk` (P4), `incomplete_sentence` (P5), `text_completion` (P6), `single_passage` / `multiple_passages` (P7).
`content` theo Part (Zod, `api/exams/examContentModel.ts`): `topic`, `speakers[]`, `script[]` (lượt thoại), `intro`,
`graphic` (loại + mô tả dạng bảng/văn bản), `image` (url, source ai|stock|own, license, altText), `passages[]`
(loại văn bản, tiêu đề, nội dung), `talkType`, `provenance` (người/AI tạo, phiên bản prompt, giấy phép TTS/ảnh).

Migration chỉ **thêm** bảng và cột (`user.role` mặc định `student`), không đụng dữ liệu cũ.

## 6. API (`/api/v1/admin/exams`, cần đăng nhập + vai trò)

| Method | Đường dẫn | Ghi chú |
| --- | --- | --- |
| GET | `/admin/exams` | Danh sách: tiêu đề, trạng thái, số câu đã có, cập nhật lúc |
| POST | `/admin/exams` | Tạo đề nháp |
| GET | `/admin/exams/:id` | Đề đầy đủ (các Part, nhóm, câu, đáp án, số câu tính sẵn) |
| PATCH | `/admin/exams/:id` | Sửa tiêu đề/mô tả (chỉ `draft`) |
| DELETE | `/admin/exams/:id` | Xóa đề (admin) |
| POST | `/admin/exams/:id/groups` | Thêm nhóm (Part, content, questions) vào cuối Part |
| PUT | `/admin/exams/:id/groups/:groupId` | Thay nội dung nhóm và câu hỏi của nhóm |
| DELETE | `/admin/exams/:id/groups/:groupId` | Xóa nhóm khỏi đề |
| POST | `/admin/exams/:id/groups/:groupId/move` | `{ direction: "up" | "down" }` trong cùng Part |
| GET | `/admin/exams/:id/validation` | Báo cáo kiểm tra |
| POST | `/admin/exams/:id/status` | `{ status }`, kiểm tra quyền + chuyển hợp lệ; xuất bản khi không có lỗi |
| GET | `/admin/exams/:id/audio-script` | Kịch bản audio phần nghe + thời lượng ước lượng |

Lỗi theo `ServiceResponse` sẵn có; 401 chưa đăng nhập, 403 thiếu vai trò, 404 không có đề, 409 đề không ở `draft`
hoặc chuyển trạng thái không hợp lệ, 422 xuất bản khi còn lỗi (kèm báo cáo).

## 7. Web

- Route `/admin/exams` (danh sách + nút "Tạo đề"), `/admin/exams/:examId` (trình sửa đề). Bọc `RequireRole`
  (chưa đăng nhập → đăng nhập; học viên → trang "Bạn không có quyền vào trang này").
- Thanh bên: nhóm "Quản trị" với "Đề thi" chỉ hiện khi vai trò là editor/reviewer/admin.
- Trình sửa đề: đầu trang (tiêu đề, trạng thái, nút chuyển trạng thái), thẻ tổng quan 7 Part với `ProgressBar`
  "đã có/cần có", danh sách nhóm theo Part (số câu, tóm tắt, sửa, lên/xuống, xóa), form nhóm theo Part trong
  `Sheet`, thẻ "Kiểm tra" liệt kê lỗi/cảnh báo, thẻ "Kịch bản audio".
- FSD: `entities/exam` (kiểu, query key, API client), `features/exam-group-editor` (form từng Part),
  `features/exam-status`, `pages/admin-exams`, `pages/admin-exam-editor`; tiện ích dùng chung đưa vào `shared/`.
- Theo DESIGN.md: chỉ semantic token, `shared/ui`, mọi gọi API qua TanStack Query, khóa nút khi đang gửi.

## 8. Pháp lý (theo tài liệu nghiên cứu)

- Không nạp đề, sách hay audio ETS vào hệ thống; trang admin nhắc điều này ở đầu trình sửa đề.
- Dùng "TOEIC®" như tính từ; không ghép tên mới. Footer trang giới thiệu đã có câu "TOEIC is a registered trademark
  of ETS. This product is not endorsed or approved by ETS." (`pages/landing/ui/landing-footer.tsx`).
- Lưu nguồn gốc (người/AI, giấy phép ảnh, nhà cung cấp và giọng TTS) trong `content.provenance`.

## 9. Chia bước (mỗi bước một PR, CI xanh rồi merge vào `main`)

1. **EXAM-01** (Docs) Thiết kế này, file task, scope `exam` trong quy ước Git.
2. **EXAM-02** (BE) `user.role` + `requireRole` + script `set-user-role`.
3. **EXAM-03** (BE) Blueprint, model Zod nội dung từng Part, validator (hàm thuần, test kỹ).
4. **EXAM-04** (BE) Bảng DB + migration, repository/service, API admin đề thi.
5. **EXAM-05** (FE) Vai trò trong session, `RequireRole`, menu Quản trị, trang danh sách + tạo đề.
6. **EXAM-06** (FE) Trình sửa đề: tổng quan Part, kiểm tra, trạng thái, form Part 5–7.
7. **EXAM-07** (FE) Form Part 1–4 (người nói, accent, lượt thoại, đồ họa, ảnh).
8. **EXAM-08** (BE + FE) Kịch bản audio, gán giọng, adapter TTS stub.

## 10. Việc người dùng phải làm sau khi merge

- Cấp vai trò cho tài khoản của mình trên VPS:
  `cd /srv/tox && docker compose run --rm backend node dist/cli/setUserRole.js <email> admin`
  (local: `cd backend && pnpm user:role <email> admin`). Đăng xuất rồi đăng nhập lại không cần: phiên đọc vai trò từ DB.
- Khi muốn tạo audio thật: tài khoản Azure AI Speech (key + region) và object storage (R2/S3) — chưa cần ở giai đoạn này.
