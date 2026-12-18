# ROOM-06 Phòng thi chế độ Reading: kế hoạch

**Goal:** học viên làm 100 câu Part 5–7 trong 75 phút ở `/attempts/:attemptId`: chọn đáp án, đánh dấu, chuyển câu,
đồng hồ theo giờ server, tự lưu (máy trước, server sau), nộp có xác nhận, hết giờ tự nộp.

**Spec:** [docs/superpowers/specs/2026-12-18-phong-thi-design.md](../specs/2026-12-18-phong-thi-design.md) mục 4, 8;
`docs/design/DESIGN.md` (ExamTimer, QuestionNavigator, QuestionCard, split view).

## Ràng buộc chung

- Toàn màn hình, không thanh bên; dùng được ở 360px; nút ≥ 44px; trạng thái không chỉ bằng màu.
- Phím 1–4 hoặc A–D chọn đáp án câu hiện tại, ←/→ chuyển câu; bỏ qua khi đang gõ trong ô nhập, có phím bổ trợ hoặc
  hộp thoại đang mở.
- Đồng hồ: `deadlineAt − (Date.now() + lệch)`, lệch = `serverNow − giờ máy` lúc tải lượt. Dưới 5 phút `warning`,
  dưới 1 phút `danger` kèm biểu tượng; chỉ báo trình đọc màn hình ở mốc 5 phút và 1 phút.
- Tự lưu: mỗi thay đổi ghi ngay `localStorage` (`tox.attempt.<id>`: đáp án + danh sách câu chưa gửi); gửi server
  gom sau 1,5 giây, thêm mỗi 30 giây, khi có mạng lại (`online`) và khi rời trang (`fetch` `keepalive`). Câu chưa
  gửi trên máy thắng đáp án server khi tải lại.
- Gửi `PATCH /attempts/:id/answers` giá trị tuyệt đối mỗi câu (`choice`, `isMarked`, `timeSpentMs`, `changeCount`).
- Nộp: gửi nốt câu chưa gửi rồi `POST /attempts/:id/submit`, sang `/attempts/:id/result` (ROOM-07; tới lúc đó là
  trang "sắp ra mắt"). Lượt đã nộp mở lại thì chuyển thẳng tới trang kết quả.

## Quyết định

- Không cài Zustand: một trang, `useReducer` đủ (giống ROOM chat AI, plan 2026-12-03).
- Logic bài làm đặt ở `pages/exam-room/model` thay vì `features/take-exam`: chỉ một trang dùng, steiger coi slice
  một người dùng là thừa.
- Mỗi màn hình một câu; Part 6–7 hiện đoạn văn của nhóm bên trái (60%), câu bên phải (40%), cuộn độc lập; dưới `md`
  hai tab "Đoạn văn | Câu hỏi". Part 6: `{{k}}` trong đoạn văn hiện thành "(số câu) ______".

## Task 1: API và UI dùng chung

- `apiRequest` nhận thêm `{ keepalive }`.
- `entities/attempt`: kiểu `StudentExam`, `AttemptDetail`, `AnswerInput`; `attemptApi.get/saveAnswers/submit`;
  `useAttemptQuery` (không tự tải lại), `useSubmitAttempt`.
- `shared/ui`: `AlertDialog` (radix), `ExamTimer`, `QuestionNavigator`.
- Test: `ExamTimer` đổi màu và nhãn theo mốc; `QuestionNavigator` ghi rõ đã làm / đánh dấu / câu hiện tại.

## Task 2: trạng thái bài làm và tự lưu

- `model/answers.ts` reducer: chọn (đếm số lần đổi), đánh dấu, cộng thời gian, đánh dấu đã gửi.
- `model/storage.ts`: đọc / ghi bản trên máy, gộp với đáp án server.
- `model/use-autosave.ts`, `model/use-exam-clock.ts`, `model/use-exam-keys.ts`.

## Task 3: trang `pages/exam-room`

Thanh trên (tên đề, `ExamTimer`, trạng thái lưu, "Nộp bài"), câu hỏi, thanh dưới (Câu trước, Đánh dấu, Câu sau,
Danh sách câu mở `Sheet` có `QuestionNavigator`), hộp xác nhận nêu số câu bỏ trống và đánh dấu, màn hình hết giờ.

## Test (điều kiện xong)

- Tải lại trang giữ đáp án (bản trên máy chưa gửi thắng bản server).
- Mất mạng: hiện câu báo, đáp án vẫn giữ; có mạng lại thì gửi tiếp.
- Hết giờ thì tự nộp và sang trang kết quả.
- Phím 1–4 / A–D / ←→; hộp xác nhận đếm đúng câu bỏ trống và đánh dấu; lượt đã nộp chuyển sang kết quả.
