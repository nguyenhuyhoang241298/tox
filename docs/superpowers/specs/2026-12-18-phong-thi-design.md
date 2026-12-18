# Thiết kế: Trang làm bài thi cho học viên (phòng thi)

| Thuộc tính | Giá trị |
| --- | --- |
| Ngày | 18/12/2026 |
| Task | ROOM-01 → ROOM-08 ([docs/tasks/exam-room.md](../../tasks/exam-room.md)) |
| Liên quan spec | [yeu-cau-ban-dau.md](../../spec/yeu-cau-ban-dau.md) CB-03 đến CB-06, CB-09 đến CB-13, PF-04, PF-06, PF-12; [kiến trúc v1](../../architecture/v1.md) mục 3.2–3.3 và 4 |
| Dựa trên | [Thiết kế trang admin tạo đề](./2026-12-14-cms-tao-de-thi-design.md) (EXAM-01 → EXAM-08) |
| Trạng thái | Đã duyệt (18/12/2026), đang triển khai |

## 1. Mục đích

Học viên đã đăng nhập làm được một đề đã xuất bản giống thi thật: chọn đề, làm bài có đồng hồ, tự lưu, nộp bài, xem
điểm ước tính, kết quả theo Part và xem lại từng câu với đáp án và giải thích. Đây là phần chính của TOX, dựng trên
đề do trang admin tạo ra.

**Quyết định của người dùng (18/12/2026):** phần nghe chưa có audio, nên mở trước chế độ **chỉ Reading** (Part 5–7,
100 câu, 75 phút, điểm Reading). Full test 200 câu mở khi có audio thật (ROOM-08).

**Không làm đợt này:** luyện theo Part (CB-07), mini test (CB-16), khách làm thử không đăng nhập, khóa đề theo gói
Premium, bình luận, PWA offline đầy đủ, phân tích hành vi sâu (NC-04), tạo audio thật.

**Thất bại dù chạy được nếu:**

- Đáp án, giải thích hay kịch bản phần nghe xuống trình duyệt trước khi nộp bài (PF-06).
- Tải lại trang hoặc rớt mạng làm mất đáp án đã chọn (CB-06, PF-04).
- Gửi được đáp án sau khi hết giờ, hoặc đồng hồ chỉ chạy theo máy người dùng.
- Admin sửa một đề đã xuất bản làm thay đổi kết quả của bài đã nộp.
- Người này đọc được bài làm của người khác.

## 2. Hiện trạng

- Đề nằm ở `exam`, `question_group`, `exam_item`, `question`. Đáp án (`question.answer`) và giải thích
  (`explanation_vi`, `extras`) nằm trên câu hỏi, nên API cho học viên phải lọc bỏ.
- Chỉ có API quản trị `/api/v1/admin/exams`. Trên web `/tests` và `/history` đang là trang "sắp có".
- `shared/ui` có `AnswerOption`, `ReadingPassage`, `ProgressBar`; DESIGN.md đã định sẵn `QuestionCard`, `AudioPlayer`,
  `ExamTimer`, `QuestionNavigator`, `ScoreSummary`, `ExplanationPanel` và bố cục chia đôi bài đọc.
- Admin gỡ xuất bản rồi sửa được đề, nên bài làm phải trỏ vào bản chụp đề lúc xuất bản, không trỏ vào câu hỏi đang sửa.
- Part 1–2 trong đề thật không in lựa chọn, chỉ đọc: không có audio thì không làm đúng kiểu thi.
- Validator chỉ cho xuất bản đề đủ 200 câu; đề có kịch bản nghe nhưng chưa có audio vẫn xuất bản được.

## 3. Hướng tiếp cận

### 3.1 Phần nghe khi chưa có audio

| Hướng | Đánh đổi | Kết quả |
| --- | --- | --- |
| **A. Mở trước chế độ chỉ Reading** | Dùng thật được ngay, giống thi thật, không tốn tiền; phòng thi xây sẵn chỗ cho phần nghe. Chưa có điểm tổng 990. | **Chọn** (người dùng) |
| B. Đọc kịch bản bằng giọng của trình duyệt | Làm full test ngay; nhưng giọng mỗi máy khác, thiếu accent Anh/Úc/Canada, iOS hạn chế. | Loại |
| C. Hiện kịch bản nghe thành chữ | Dễ nhất; nhưng phần nghe thành bài đọc, điểm Listening vô nghĩa. | Loại |

### 3.2 Giữ kết quả ổn định khi đề bị sửa

| Hướng | Đánh đổi | Kết quả |
| --- | --- | --- |
| **A. Bảng `exam_version`: bản chụp JSONB của đề mỗi lần xuất bản; lượt làm trỏ vào bản chụp** | Kết quả cũ không đổi; đọc đề cho phòng thi là một dòng; dung lượng theo số lần xuất bản, không theo số lượt. | **Chọn** |
| B. Lưu bản chụp trên từng lượt làm | Đơn giản; nhưng mỗi lượt chép cả đề (vài trăm KB). | Loại |
| C. Khóa sửa đề khi đã có lượt làm | Không thêm bảng; nhưng không sửa được lỗi chính tả trong đề đang dùng. | Loại |

### 3.3 Hết giờ

Server lưu `deadline_at` và quyết định hết giờ, cho trễ 30 giây vì mạng chậm. Không có tác vụ chạy nền: request nào
tới một lượt đã quá hạn thì server tự nộp và chấm lượt đó trước khi trả lời (quyết định của agent: không cần worker,
đúng kiến trúc v1 "chưa dùng hàng đợi").

## 4. Luồng người dùng

1. **Kho đề `/tests`:** thẻ cho từng đề đã xuất bản: tên, "Reading · 100 câu · 75 phút", trạng thái chưa làm / đang
   làm dở / đã làm kèm điểm gần nhất; nút "Bắt đầu" hoặc "Làm tiếp".
2. **Giới thiệu đề `/tests/:examId`:** cấu trúc Part 5–7, thời gian, quy định (hết giờ tự nộp, điểm là ước tính), nút
   "Bắt đầu làm bài".
3. **Phòng thi `/attempts/:attemptId`:** toàn màn hình, không thanh bên. Đầu trang: tên phần, `ExamTimer`, nút "Nộp bài".
   `QuestionNavigator` (đã làm, đánh dấu, câu hiện tại). Part 5 một câu mỗi màn hình; Part 6–7 chia đôi (bài đọc 60%,
   câu hỏi 40%, cuộn độc lập), dưới `md` là hai tab "Đoạn văn | Câu hỏi". Phím 1–4 hoặc A–D chọn, ←/→ chuyển câu.
4. **Nộp bài:** hộp xác nhận nêu số câu bỏ trống và số câu đánh dấu. Hết giờ thì tự nộp.
5. **Kết quả `/attempts/:attemptId/result`:** điểm (ghi rõ "điểm ước tính"), đúng / sai / bỏ trống, tỉ lệ đúng theo Part
   và theo dạng câu (`skillTag`), thời gian làm.
6. **Xem lại `/attempts/:attemptId/review`:** từng câu với lựa chọn của bạn, đáp án đúng, giải thích tiếng Việt, đoạn
   trích làm bằng chứng (`extras.evidence`); Part 1–4 có transcript khi có full test.
7. **Lịch sử `/history`:** mọi lượt đã nộp, mở lại kết quả và bài cũ.

Quy tắc: full test (sau này) làm lần lượt Listening theo audio rồi Reading 75 phút, đã sang Reading thì không quay
lại. Trong Reading đi lại tự do. Mỗi người chỉ có một lượt đang làm dở cho mỗi đề; làm lại tạo lượt mới.

## 5. Dữ liệu (migration chỉ thêm)

```
exam_version    id, exam_id → exam (set null), title, version int, snapshot jsonb, question_count int,
                created_at; unique (exam_id, version)
attempt         id, user_id → user (cascade), exam_version_id → exam_version (restrict), mode (full | reading),
                status (in_progress | submitted), section (listening | reading),
                started_at, section_started_at, deadline_at, submitted_at, submit_reason (user | timeout),
                listening_correct, reading_correct, listening_score, reading_score, total_score,
                score_table_version
attempt_answer  attempt_id → attempt (cascade), question_id uuid, choice (A–D, null = bỏ trống), is_marked,
                change_count, time_spent_ms, updated_at; PK (attempt_id, question_id)
```

- `snapshot`: nhóm (Part, set type, content, thứ tự) và câu hỏi đầy đủ (kể cả đáp án, giải thích) đúng như lúc xuất
  bản; số câu tính lại từ bản chụp bằng hàm đánh số sẵn có. Chỉ server đọc.
- Xóa đề không xóa lịch sử: `exam_id` thành null, bản chụp và lượt làm vẫn còn (tiêu đề lưu trên bản chụp).
- Ghi `exam_version` trong cùng transaction chuyển sang `published`. Đề đã xuất bản trước khi có bảng: tạo bản chụp ở
  lượt làm đầu tiên.
- `attempt_answer.question_id` là id trong bản chụp, không khóa ngoại vào `question` (câu có thể bị xóa sau).
- Một lượt `in_progress` mỗi (user, exam): partial unique index.

## 6. API (`/api/v1`, cần đăng nhập)

| Method | Đường dẫn | Ghi chú |
| --- | --- | --- |
| GET | `/exams` | Đề đã xuất bản (bản mới nhất) + trạng thái của mình: chưa làm, lượt dở, điểm gần nhất |
| GET | `/exams/:id` | Tổng quan, chế độ làm được (`reading`; `full` khi có audio) |
| POST | `/attempts` | `{ examId, mode }`; đã có lượt dở thì trả lượt đó (200), không tạo mới |
| GET | `/attempts/:id` | Đề **không đáp án** + đáp án đã chọn + `serverNow`, `deadlineAt`; quá hạn thì tự nộp và trả trạng thái đã nộp |
| PATCH | `/attempts/:id/answers` | `{ answers: [{ questionId, choice, isMarked, timeSpentMs, changeCount }] }`, idempotent; quá hạn 409 |
| POST | `/attempts/:id/submit` | Chấm trong một transaction; nộp lần hai trả kết quả cũ |
| GET | `/attempts/:id/result` | Điểm, thống kê theo Part và `skillTag` (chỉ khi đã nộp, chưa nộp 409) |
| GET | `/attempts/:id/review` | Đáp án, giải thích, bằng chứng (chỉ khi đã nộp) |
| GET | `/attempts` | Lịch sử lượt đã nộp, mới nhất trước |
| POST | `/attempts/:id/section` | Listening → Reading (chỉ full test, ROOM-08) |

- Lượt của người khác trả 404. Đề không còn xuất bản vẫn làm tiếp / xem lại được lượt cũ (đọc từ bản chụp).
- **Lọc nội dung (PF-06):** hàm thuần `toStudentExam(snapshot, mode)` bỏ `answer`, `explanationVi`, `extras`,
  `difficulty`, `skillTag`, `script`, `speakers`, `provenance`, giấy phép ảnh. Part 1–2 chỉ trả chữ cái lựa chọn,
  không trả chữ. Part 3–4 trả câu hỏi và lựa chọn (đề in), đồ họa. Part 6 giữ `{{n}}` để web vẽ chỗ trống. Chế độ
  `reading` chỉ trả Part 5–7.
- Module: `api/catalog` (kho đề), `api/attempts` (lượt làm, lưu, nộp), `api/scoring` (hàm thuần). Đọc đề qua
  `examService`, không đọc thẳng bảng của module khác (kiến trúc v1).

## 7. Chấm điểm

ETS không công bố bảng quy đổi chính thức. `api/scoring/scaleTable.ts` giữ bảng ước tính số câu đúng (0–100) →
5–495 cho từng kỹ năng, đơn điệu không giảm, có `SCORE_TABLE_VERSION` lưu vào từng lượt; màn hình luôn ghi "điểm ước
tính" (CB-09). Đổi bảng sau này không làm sai điểm cũ (điểm đã lưu trên lượt). Chế độ `reading` chỉ có điểm Reading.
Thống kê: đúng / sai / bỏ trống, theo Part, theo `skillTag`, thời gian làm (từ `started_at` tới `submitted_at`).

## 8. Web

- FSD: `entities/attempt` (kiểu, query key, API), `features/take-exam` (trạng thái bài làm, đồng hồ, điều hướng,
  đánh dấu, tự lưu, nộp), `pages/tests`, `pages/exam-intro`, `pages/exam-room`, `pages/attempt-result`,
  `pages/attempt-review`, `pages/history`.
- `shared/ui` mới theo DESIGN.md: `QuestionCard`, `ExamTimer`, `QuestionNavigator`, `ScoreSummary`,
  `ExplanationPanel`, hộp xác nhận (`alert-dialog` của shadcn); `AudioPlayer` ở ROOM-08.
- Trạng thái bài làm: Zustand (kiến trúc v1 đã chọn), thêm ở ROOM-06.
- Tự lưu: mỗi lần chọn ghi ngay vào `localStorage` (`readStorage` / `writeStorage`, khóa theo `attemptId`); gửi
  server gom sau 1,5 giây, thêm một lần mỗi 30 giây và khi rời trang (`fetch` `keepalive`). Mất mạng: giữ hàng chờ
  trên máy, hiện "Đang mất mạng, đáp án vẫn được giữ trên máy này", có mạng lại thì gửi tiếp. Đáp án trên máy mới hơn
  server thì máy thắng.
- Đồng hồ: `deadlineAt − (Date.now() + lệch)`, lệch tính từ `serverNow`; dưới 5 phút màu `warning`, dưới 1 phút
  `danger` kèm biểu tượng; `aria-live` chỉ báo các mốc.
- Mọi gọi API qua TanStack Query, khóa nút khi đang gửi, test bấm hai lần chỉ gửi một request (CLAUDE.md).
- Phòng thi nằm ngoài `AppShell` (không thanh bên, không bong bóng chat AI).

## 9. Chia bước (mỗi bước một PR, CI xanh rồi merge vào `main`)

1. **ROOM-01** (Docs) Thiết kế này, file task, scope `exam-room` trong quy ước Git.
2. **ROOM-02** (BE) `exam_version` + bản chụp khi xuất bản + `toStudentExam`.
3. **ROOM-03** (BE) `attempt`, `attempt_answer`; API kho đề, bắt đầu lượt, đọc lượt, lưu đáp án; seed đề mẫu 200 câu
   cho local và E2E.
4. **ROOM-04** (BE) Bảng quy đổi ước tính, nộp bài, tự nộp khi quá hạn, API kết quả, xem lại, lịch sử.
5. **ROOM-05** (FE) Kho đề `/tests`, trang giới thiệu đề, bắt đầu / làm tiếp.
6. **ROOM-06** (FE) Phòng thi chế độ Reading.
7. **ROOM-07** (FE) Kết quả, xem lại, lịch sử.
8. **ROOM-08** (BE + FE) Phần nghe và full test, khi đã có audio thật.

## 10. Việc người dùng phải làm

- Để thử trên production cần ít nhất một đề đã xuất bản đủ 200 câu: cấp vai trò `admin` bằng `setUserRole` (mục 10
  thiết kế trang admin) rồi soạn và xuất bản đề.
- Full test cần tài khoản Azure AI Speech và object storage (nhánh việc audio, chưa cần ngay).
