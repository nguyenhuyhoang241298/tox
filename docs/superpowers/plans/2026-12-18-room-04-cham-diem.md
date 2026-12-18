# ROOM-04 Chấm điểm, nộp bài, kết quả, xem lại, lịch sử: kế hoạch

**Goal:** học viên nộp bài (hoặc bị tự nộp khi hết giờ), xem điểm ước tính, xem lại đáp án và lịch sử.

**Spec:** [docs/superpowers/specs/2026-12-18-phong-thi-design.md](../specs/2026-12-18-phong-thi-design.md) mục 3.3, 6, 7.

## Ràng buộc chung

- Điểm luôn là "ước tính" (`scoreIsEstimate: true`); bảng có `SCORE_TABLE_VERSION`, điểm lưu trên lượt lúc nộp.
- Chế độ `reading`: chỉ điểm Reading, `totalScore` null.
- Không có tác vụ nền: request chạm vào lượt quá hạn (hạn + 30 giây) thì tự nộp lượt đó trước, lý do `timeout`, giờ
  nộp là hạn chót.
- Chưa nộp: `result`, `review` trả 409. Lượt của người khác 404.

## Task 1: `api/scoring` (hàm thuần)

- `scaleTable.ts`: mốc nội suy, làm tròn bội số 5, kẹp 5–495; `estimateScore(skill, correct)`.
- `grade.ts`: `gradeAttempt(snapshot, mode, answers)` → từng câu, tổng đúng / sai / bỏ trống, theo Part, theo
  `skillTag`, điểm.
- Test: bảng 0 → 5, 100 → 495, không giảm, bội số 5; chấm Reading đúng hết 495; đáp án Part 1–4 không tính ở
  chế độ Reading; full test cộng hai kỹ năng.

## Task 2: nộp và tự nộp trong `attemptService`

`finalize(row, reason)` (khóa dòng, đã nộp thì trả nguyên), `settle(row)` cho lượt quá hạn, gọi ở đọc lượt, lưu,
bắt đầu lại, kết quả, xem lại, kho đề, lịch sử. API: `POST /attempts/:id/submit`, `GET /attempts/:id/result`,
`GET /attempts/:id/review`, `GET /attempts`.

## Test

`attemptApi.test.ts` khối ROOM-04: 60 đúng / 10 sai / 30 trống chấm đúng; nộp lại giữ kết quả cũ; sau nộp không
lưu được; xem lại có đáp án và giải thích; hết giờ tự nộp với giờ nộp là hạn chót; bắt đầu lại sau lượt quá hạn tạo
lượt mới; lịch sử đúng thứ tự, không lẫn người khác.
