// Tạo lại đề mẫu 200 câu đã xuất bản cho local và E2E (ROOM-03). Chỉ gọi từ scripts/e2e-seed.ts, không chạy trên
// DB thật (e2eSeedGuard chặn). Nội dung là đề tự viết trong sampleExam.ts, không lấy của ETS.
import { eq } from "drizzle-orm";
import { examRepository, type NewGroup } from "@/api/exams/examRepository";
import { examService } from "@/api/exams/examService";
import { validExam } from "@/api/exams/sampleExam";
import { db } from "@/db";
import { exam } from "@/db/schema";

export const SAMPLE_EXAM_TITLE = "Đề mẫu E2E";

/** Xóa đề mẫu cũ (lượt làm và bản chụp cũ vẫn còn) rồi tạo và xuất bản đề mới. Trả id đề. */
export async function seedSampleExam(createdBy: string): Promise<string> {
	const old = await db.select({ id: exam.id }).from(exam).where(eq(exam.title, SAMPLE_EXAM_TITLE));
	for (const row of old) await examRepository.delete(row.id);

	const created = await examRepository.create({
		title: SAMPLE_EXAM_TITLE,
		description: "Đề tự viết để thử phòng thi trên máy và trong E2E.",
		createdBy,
	});
	await examRepository.transaction(async (tx) => {
		for (const group of validExam().groups) {
			const body: NewGroup = {
				part: group.part,
				setType: group.setType,
				content: group.content as Record<string, unknown>,
				questions: group.questions.map(({ id: _id, position: _position, ...q }) => q),
			} as NewGroup;
			await examRepository.addGroup(tx, created.id, body, createdBy);
		}
		await examRepository.setStatus(tx, created.id, "review");
	});
	const published = await examService.changeStatus(created.id, "published", { id: createdBy, role: "admin" });
	if (!published.success) throw new Error(`Không xuất bản được đề mẫu: ${published.message}`);
	return created.id;
}
