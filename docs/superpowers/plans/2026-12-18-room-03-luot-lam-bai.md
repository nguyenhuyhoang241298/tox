# ROOM-03 Lượt làm bài và API phòng thi: kế hoạch

**Goal:** học viên xem kho đề, bắt đầu (hoặc làm tiếp) một lượt chế độ Reading, đọc đề không đáp án và lưu đáp án.

**Spec:** [docs/superpowers/specs/2026-12-18-phong-thi-design.md](../specs/2026-12-18-phong-thi-design.md) mục 3.3, 5, 6.

## Ràng buộc chung

- Migration chỉ thêm bảng. Reading: 75 phút, cho trễ 30 giây. `full` trả 409 tới khi có audio (ROOM-08).
- Lượt của người khác trả 404. Một lượt `in_progress` mỗi (user, exam): partial unique index.
- Đọc đề qua `examService` (`publishedVersion`, `publishedVersions`, `versionById`), không đọc bảng đề từ module khác.
- Tự nộp khi quá hạn, chấm điểm, kết quả thuộc ROOM-04; ở bước này lượt quá hạn chỉ bị từ chối lưu (409).

## Task 1: bảng `attempt`, `attempt_answer`

`backend/src/db/schema/attempt.ts`, migration `0006_attempt`. `attempt` có thêm `exam_id` (set null) để index một lượt
dở theo đề; các cột điểm có sẵn cho ROOM-04.

## Task 2: module `api/attempts`

- `rules.ts`: `AVAILABLE_MODES`, `READING_DURATION_MS`, `DEADLINE_GRACE_MS`, `isPastDeadline`.
- `attemptService.start` (201 tạo mới, 200 lượt dở sẵn có, bấm cùng lúc dựa vào `ON CONFLICT DO NOTHING`),
  `get` (đề `toStudentExam`, `serverNow`), `saveAnswers` (kiểm tra câu thuộc đề và chữ cái hợp lệ trước, rồi khóa
  dòng lượt, kiểm tra trạng thái và hạn, upsert), `progressByExam`.
- Lưu ý pglite trong test chỉ có một kết nối: không gọi truy vấn ngoài transaction khi transaction đang mở.

## Task 3: module `api/catalog`

`GET /exams`, `GET /exams/:id`: bản chụp mới nhất của đề đang xuất bản, chế độ làm được, số câu theo Part, tiến độ
của người xem.

## Task 4: seed đề mẫu

Đề mẫu chuyển từ `__tests__/fixtures.ts` sang `api/exams/sampleExam.ts` (test vẫn import đường cũ).
`seedSampleExam` tạo lại và xuất bản "Đề mẫu E2E"; `scripts/e2e-seed.ts` gọi sau khi tạo user E2E.

## Test

`backend/src/api/attempts/__tests__/attemptApi.test.ts`: cần đăng nhập; kho đề chỉ có đề đã xuất bản (Reading 100
câu 75 phút, 30/16/54 theo Part); bắt đầu hai lần cùng lúc chỉ một lượt; đề không đáp án; lượt người khác 404; lưu
lại không lỗi và ghi đè; câu ngoài đề 400; quá hạn + 30 giây 409; đề về nháp hay bị xóa vẫn đọc được lượt cũ; seed
chạy lại được.
