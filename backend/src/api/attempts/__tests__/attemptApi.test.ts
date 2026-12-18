import { eq } from "drizzle-orm";
import request from "supertest";
import {
	markVerified,
	ORIGIN,
	sessionCookie,
	signIn,
	signUp,
	userId,
	WARM_UP_TIMEOUT_MS,
	warmUpServer,
} from "@/api/auth/__tests__/helpers";
import { setUserRole } from "@/api/auth/userRole";
import type { GroupBody } from "@/api/exams/examModel";
import { examRepository } from "@/api/exams/examRepository";
import { examService } from "@/api/exams/examService";
import { validExam } from "@/api/exams/sampleExam";
import { SAMPLE_EXAM_TITLE, seedSampleExam } from "@/api/exams/seedSampleExam";
import { mailer } from "@/common/mailer";
import { attempt, attemptAnswer } from "@/db/schema";
import { installCaptchaStub } from "@/test/captchaStub";

vi.mock("@/db", () => import("@/test/testDb").then((m) => m.createTestDbModule()));

const PASSWORD = "mat khau rat dai cho test";
const USERS = ["an", "binh", "admin"] as const;
type Who = (typeof USERS)[number];
const cookies = {} as Record<Who, string>;
let ipCounter = 10;

beforeAll(async () => {
	await warmUpServer();
	installCaptchaStub();
	vi.spyOn(mailer, "send").mockResolvedValue(undefined);
	const { db } = await import("@/db");
	for (const who of USERS) {
		const email = `${who}@room.test`;
		const ip = `203.0.113.${ipCounter++}`;
		await signUp(ip, { name: who, email, password: PASSWORD });
		await markVerified(email);
		if (who === "admin") await setUserRole(db, email, "admin");
		const res = await signIn(ip, { email, password: PASSWORD });
		expect(res.status).toBe(200);
		cookies[who] = sessionCookie(res);
	}
}, WARM_UP_TIMEOUT_MS);

afterAll(async () => {
	const { closeDatabase } = await import("@/db");
	await closeDatabase();
});

type Method = "get" | "post" | "patch";
async function api(method: Method, path: string, as: Who | null, body?: object) {
	const { app } = await import("@/server");
	let req = request(app)
		[method](`/api/v1${path}`)
		.set("Origin", ORIGIN)
		.set("X-Forwarded-For", `198.51.100.${(ipCounter++ % 250) + 1}`);
	if (as) req = req.set("Cookie", cookies[as]);
	return body ? req.send(body) : req;
}

/** Đề đủ 200 câu đã xuất bản (thêm thẳng qua repository, xuất bản qua examService như admin). */
async function publishedExam(title: string): Promise<string> {
	const adminId = await userId("admin@room.test");
	const created = await examRepository.create({ title, description: "Đề để thử phòng thi", createdBy: adminId });
	await examRepository.transaction(async (tx) => {
		for (const g of validExam().groups) {
			const body = {
				part: g.part,
				setType: g.setType,
				content: g.content as Record<string, unknown>,
				questions: g.questions.map(({ id: _id, position: _p, ...q }) => q),
			} as GroupBody;
			await examRepository.addGroup(tx, created.id, body, adminId);
		}
		await examRepository.setStatus(tx, created.id, "review");
	});
	const res = await examService.changeStatus(created.id, "published", { id: adminId, role: "admin" });
	expect(res.statusCode).toBe(200);
	return created.id;
}

/** Câu đầu của Part 5 và Part 1 (Part 1 không có trong chế độ Reading) theo bản chụp đang xuất bản. */
async function questionIds(examId: string) {
	const version = await examService.publishedVersion(examId);
	const groups = version?.snapshot.groups ?? [];
	const firstOf = (part: number) => groups.find((g) => g.part === part)?.questions[0]?.id ?? "";
	return { part5: firstOf(5), part1: firstOf(1) };
}

describe("kho đề và lượt làm bài (ROOM-03)", () => {
	let examId: string;
	beforeAll(async () => {
		examId = await publishedExam("Đề phòng thi 1");
	});

	it("cần đăng nhập", async () => {
		expect((await api("get", "/exams", null)).status).toBe(401);
		expect((await api("post", "/attempts", null, { examId, mode: "reading" })).status).toBe(401);
	});

	it("kho đề chỉ có đề đã xuất bản, chế độ Reading 100 câu 75 phút", async () => {
		const draft = await examRepository.create({
			title: "Đề nháp",
			description: null,
			createdBy: await userId("admin@room.test"),
		});
		const res = await api("get", "/exams", "an");
		expect(res.status).toBe(200);
		const ids = res.body.responseObject.map((e: { id: string }) => e.id);
		expect(ids).toContain(examId);
		expect(ids).not.toContain(draft.id);
		const item = res.body.responseObject.find((e: { id: string }) => e.id === examId);
		expect(item.modes).toEqual([
			{
				mode: "reading",
				questionCount: 100,
				durationMinutes: 75,
				parts: [
					{ part: 5, questionCount: 30 },
					{ part: 6, questionCount: 16 },
					{ part: 7, questionCount: 54 },
				],
			},
		]);
		expect((await api("get", `/exams/${draft.id}`, "an")).status).toBe(404);
		expect((await api("get", `/exams/${examId}`, "an")).body.responseObject.title).toBe("Đề phòng thi 1");
	});

	it("bắt đầu hai lần (kể cả cùng lúc) chỉ có một lượt dở; full test chưa mở", async () => {
		expect((await api("post", "/attempts", "binh", { examId, mode: "full" })).status).toBe(409);
		const [a, b] = await Promise.all([
			api("post", "/attempts", "binh", { examId, mode: "reading" }),
			api("post", "/attempts", "binh", { examId, mode: "reading" }),
		]);
		expect([a.status, b.status].sort()).toEqual([200, 201]);
		expect(a.body.responseObject.id).toBe(b.body.responseObject.id);
		const again = await api("post", "/attempts", "binh", { examId });
		expect(again.status).toBe(200);
		expect(again.body.responseObject.id).toBe(a.body.responseObject.id);

		const catalog = await api("get", `/exams/${examId}`, "binh");
		expect(catalog.body.responseObject.progress.inProgress.id).toBe(a.body.responseObject.id);
		const other = await api("get", `/exams/${examId}`, "an");
		expect(other.body.responseObject.progress).toEqual({ inProgress: null, lastSubmitted: null });
	});

	it("đọc lượt: đề không đáp án, chỉ Part 5–7, hạn 75 phút; lượt người khác 404", async () => {
		const started = await api("post", "/attempts", "an", { examId, mode: "reading" });
		const id = started.body.responseObject.id;
		const res = await api("get", `/attempts/${id}`, "an");
		expect(res.status).toBe(200);
		const body = res.body.responseObject;
		const minutes = (Date.parse(body.deadlineAt) - Date.parse(body.startedAt)) / 60_000;
		expect(minutes).toBe(75);
		expect(Math.abs(Date.parse(body.serverNow) - Date.now())).toBeLessThan(60_000);
		expect(body.exam.questionCount).toBe(100);
		expect(body.exam.groups.map((g: { part: number }) => g.part)).not.toContain(1);
		expect(JSON.stringify(body.exam)).not.toMatch(/"answer"|explanationVi|"extras"/);
		expect(body.answers).toEqual([]);

		expect((await api("get", `/attempts/${id}`, "binh")).status).toBe(404);
		expect((await api("patch", `/attempts/${id}/answers`, "binh", { answers: [] })).status).toBe(400);
		const { part5 } = await questionIds(examId);
		const foreign = await api("patch", `/attempts/${id}/answers`, "binh", {
			answers: [{ questionId: part5, choice: "A" }],
		});
		expect(foreign.status).toBe(404);
	});

	it("lưu đáp án: gửi lại không lỗi, ghi đè theo câu; câu ngoài đề bị từ chối", async () => {
		const id = (await api("post", "/attempts", "an", { examId })).body.responseObject.id;
		const { part5, part1 } = await questionIds(examId);
		const first = { questionId: part5, choice: "B", isMarked: true, timeSpentMs: 4000, changeCount: 1 };
		for (let i = 0; i < 2; i++) {
			const res = await api("patch", `/attempts/${id}/answers`, "an", { answers: [first] });
			expect(res.status).toBe(200);
			expect(res.body.responseObject.saved).toBe(1);
		}
		const cleared = { ...first, choice: null, isMarked: false, changeCount: 2 };
		expect((await api("patch", `/attempts/${id}/answers`, "an", { answers: [cleared] })).status).toBe(200);
		const read = await api("get", `/attempts/${id}`, "an");
		expect(read.body.responseObject.answers).toEqual([cleared]);

		const outside = await api("patch", `/attempts/${id}/answers`, "an", {
			answers: [{ questionId: part1, choice: "A" }],
		});
		expect(outside.status).toBe(400);
		expect(outside.body.responseObject.questionIds).toEqual([part1]);
		const unknown = await api("patch", `/attempts/${id}/answers`, "an", {
			answers: [{ questionId: crypto.randomUUID(), choice: "A" }],
		});
		expect(unknown.status).toBe(400);
		const duplicated = await api("patch", `/attempts/${id}/answers`, "an", { answers: [first, first] });
		expect(duplicated.status).toBe(400);
	});

	it("quá hạn chót + 30 giây thì không nhận đáp án (409); trong 30 giây vẫn nhận", async () => {
		const id = (await api("post", "/attempts", "an", { examId })).body.responseObject.id;
		const { part5 } = await questionIds(examId);
		const { db } = await import("@/db");
		const save = () => api("patch", `/attempts/${id}/answers`, "an", { answers: [{ questionId: part5, choice: "C" }] });

		await db
			.update(attempt)
			.set({ deadlineAt: new Date(Date.now() - 10_000) })
			.where(eq(attempt.id, id));
		expect((await save()).status).toBe(200);
		await db
			.update(attempt)
			.set({ deadlineAt: new Date(Date.now() - 31_000) })
			.where(eq(attempt.id, id));
		expect((await save()).status).toBe(409);
		const [row] = await db.select().from(attemptAnswer).where(eq(attemptAnswer.attemptId, id));
		expect(row?.choice).toBe("C");
	});

	it("đề bị trả về nháp hoặc bị xóa: lượt cũ vẫn đọc được từ bản chụp, không bắt đầu lượt mới", async () => {
		const otherExam = await publishedExam("Đề sẽ xóa");
		const id = (await api("post", "/attempts", "binh", { examId: otherExam })).body.responseObject.id;
		const adminId = await userId("admin@room.test");
		expect((await examService.changeStatus(otherExam, "draft", { id: adminId, role: "admin" })).statusCode).toBe(200);
		expect((await api("post", "/attempts", "an", { examId: otherExam })).status).toBe(404);
		expect((await api("get", `/attempts/${id}`, "binh")).status).toBe(200);

		await examRepository.delete(otherExam);
		const read = await api("get", `/attempts/${id}`, "binh");
		expect(read.status).toBe(200);
		expect(read.body.responseObject).toMatchObject({ examId: null, title: "Đề sẽ xóa" });
		expect((await api("get", "/exams", "binh")).body.responseObject.map((e: { id: string }) => e.id)).not.toContain(
			otherExam,
		);
	});

	it("seed đề mẫu chạy lại được: luôn đúng một đề mẫu đã xuất bản, làm được ngay", async () => {
		const adminId = await userId("admin@room.test");
		const first = await seedSampleExam(adminId);
		const second = await seedSampleExam(adminId);
		expect(second).not.toBe(first);
		const titles = (await api("get", "/exams", "an")).body.responseObject.map((e: { title: string }) => e.title);
		expect(titles.filter((t: string) => t === SAMPLE_EXAM_TITLE)).toHaveLength(1);
		expect((await api("post", "/attempts", "an", { examId: second })).status).toBe(201);
	});
});
